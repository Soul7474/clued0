"""Genera los GLB del reparto a partir de datos MakeHuman CC0.
Uso: python3 build_characters.py <carpeta assets de ara3d-data> <salida> [id...]
"""
import sys, json, io, struct, itertools, os
import numpy as np
from PIL import Image
from mhpack import load
A=sys.argv[1].rstrip('/')+'/'; OUT=sys.argv[2]
BM,BA=load(A+'base.pack'); TM,TA=load(A+'targets.pack'); CAT=json.load(open(A+'catalog.json'))
BASE=BA['positions'].reshape(-1,3); BONES=BM['bones']; BI={b['name']:i for i,b in enumerate(BONES)}
KEEP=['root','spine05','spine03','spine01','neck01','head','jaw']+[f'{n}.{s}' for s in 'LR' for n in
 ['clavicle','upperarm01','lowerarm01','lowerarm02','wrist','finger1-1','finger1-2','finger2-1','finger2-2','finger3-1','finger3-2','finger4-1','finger4-2','finger5-1','finger5-2','upperleg01','lowerleg01','foot','toe1-1','orbicularis03','eye']]
KI={k:i for i,k in enumerate(KEEP)}
def kept(n):
    if n.startswith('toe') : return 'toe1-1.'+n[-1]
    if n.startswith('metacarpal'): return 'wrist.'+n[-1]
    while n not in KI: n=BONES[BI[n]]['parent']
    return n
REMAP=np.array([KI[kept(b['name'])] for b in BONES])
W=np.zeros((len(BASE),len(KEEP)),np.float32)
for v in range(len(BASE)):
    for k in range(BA['wOff'][v],BA['wOff'][v+1]): W[v,REMAP[BA['wBone'][k]]]+=BA['wVal'][k]
W/=np.maximum(W.sum(1,keepdims=True),1e-6)

def target(p,name,w):
    if abs(w)<1e-4: return
    if name not in TM['targets']: print('  sin target',name); return
    o,n,s=TM['targets'][name]; sl=slice(o,o+n)
    idx=np.cumsum(TA['idx'][sl].astype(np.int64))
    for ax,c in enumerate('xyz'):
        d=(TA[c+'lo'][sl].astype(np.uint16)|(TA[c+'hi'][sl].astype(np.uint16)<<8))
        p[idx,ax]+=np.cumsum(d,dtype=np.uint16).astype(np.int16)*s*w
def tri(v,lo,mid,hi):  # 0..1 → pesos min/medio/max
    return {lo:max(0,1-2*v),mid:1-abs(2*v-1),hi:max(0,2*v-1)}
def body(c):
    p=BASE.copy().astype(np.float64); g=c['sex']; old=np.clip((c['age']-25)/65,0,1); ages={'young':1-old,'old':old}
    mus=tri(c.get('muscle',.5),'minmuscle','averagemuscle','maxmuscle'); wt=tri(c.get('weight',.5),'minweight','averageweight','maxweight')
    for a,w in ages.items():
        for e,ew in c['eth'].items(): target(p,f'macrodetails/{e}-{g}-{a}',w*ew)
        for (m,mw),(k,kw) in itertools.product(mus.items(),wt.items()):
            q=w*mw*kw; b=f'{g}-{a}-{m}-{k}'
            target(p,'macrodetails/universal-'+b,q)
            h=c.get('height',.5); target(p,f'macrodetails/height/{b}-'+('maxheight' if h>.5 else 'minheight'),q*abs(h-.5)*2)
            pr=c.get('prop',.75); target(p,f'macrodetails/proportions/{b}-'+('idealproportions' if pr>.5 else 'uncommonproportions'),q*abs(pr-.5)*2)
    sl={s['id']:s for gr in CAT['sliders'] for s in gr['sliders']}
    for k,v in c.get('face',{}).items():
        if k not in sl: print('  sin slider',k); continue
        for lo,hi in sl[k]['targets']:
            t=hi if v>0 else lo
            if t: target(p,t,abs(v))
    return p
def normals(p,q):
    n=np.zeros_like(p); a,b,c,d=(p[q[:,i]] for i in range(4)); f=np.cross(c-a,d-b)
    for i in range(4): np.add.at(n,q[:,i],f)
    return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9)
def split(p,n,w,q,quv,uv):
    key=np.stack([q.ravel(),quv.ravel()],1); u,inv=np.unique(key,axis=0,return_inverse=True); inv=inv.reshape(-1,4)
    t=np.concatenate([inv[:,[0,1,2]],inv[:,[0,2,3]]]); a,b,c=t.T; t=t[(a!=b)&(b!=c)&(a!=c)]
    U=uv[u[:,1]].copy(); U[:,1]=1-U[:,1]
    return dict(p=p[u[:,0]],n=n[u[:,0]],w=w[u[:,0]],uv=U,t=t)
def quads(a):
    fs=a['faceSizes']
    if (fs==4).all(): return a['faceVerts'].reshape(-1,4),a['faceUVs'].reshape(-1,4)
    o=np.concatenate([[0],np.cumsum(fs)[:-1]]).astype(int); ix=np.stack([o,o+1,o+2,np.where(fs==4,o+3,o+2)],1)
    return a['faceVerts'][ix],a['faceUVs'][ix]
def item(kind,i): return next(x for x in CAT[kind] if x['id']==i)
def fit(pack,B,mask):
    m,a=load(A+pack); r=a['refs'].reshape(-1,3); w=a['weights'].reshape(-1,3); s=np.ones(3)
    for ax,sc in enumerate(m['scale']):
        if sc: s[ax]=abs(B[int(sc[0]),ax]-B[int(sc[1]),ax])/sc[2]
    p=(B[r]*w[...,None]).sum(1)+a['offsets'].reshape(-1,3)*s
    sk=(W[r]*w[...,None]).sum(1); sk=np.maximum(sk,0); sk/=np.maximum(sk.sum(1,keepdims=True),1e-6)
    if len(a['deleteVerts']): mask[a['deleteVerts']]=False
    q,quv=quads(a); return split(p,normals(p,q),sk,q,quv,a['uvs'].reshape(-1,2))
def img(name,size,alpha,fmt='WEBP',q=84,mix=None):
    im=Image.open(A+'textures/'+name).convert('RGBA' if alpha else 'RGB')
    if mix:  # tiñe la tela y conserva las zonas claras del original (camisa)
        orig=Image.open(A+'textures/'+mix[0]).convert('RGBA' if alpha else 'RGB').resize(im.size); o=np.asarray(orig)/255.; d=np.asarray(im)/255.
        c=np.array([int(mix[1][i:i+2],16) for i in (1,3,5)])/255; k=np.clip((o[...,:3].mean(-1)-mix[2])/.12,0,1)[...,None]
        r=o.copy(); r[...,:3]=o[...,:3]*k+d[...,:3]*c*(1-k); im=Image.fromarray((r*255).astype('u1'))
    if im.width>size: im=im.resize((size,size),Image.LANCZOS)
    b=io.BytesIO(); im.save(b,fmt,quality=q,method=4); return b.getvalue()
def lin(h): 
    c=np.array([int(h[i:i+2],16) for i in (1,3,5)])/255; return [float(x) for x in np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)]
def build(c):
    B=body(c); mask=np.ones(len(B),bool); parts=[]
    for kind,key in (('outfits','outfit'),('shoes','shoes'),('hats','hat'),('hair','hair')):
        if not c.get(key): continue
        spec=c[key]; i,col,*rest=spec if isinstance(spec,(list,tuple)) else (spec,None); mix=None; it=item(kind,i); m=it['material']
        tex=m.get('dye') if col and m.get('dye') else m['diffuse']
        if rest: mix=(m['diffuse'],col,rest[0]); col=None
        parts.append((key,fit(it['file'],B,mask),dict(mix=mix,tex=tex,normal=m.get('normal'),color=col or '#ffffff',alpha=m['alpha'],ds=True,rough=m['roughness'],size=1024)))
    hidden=mask.copy()
    q=BA['faceVerts'].reshape(-1,4); quv=BA['faceUVs'].reshape(-1,4); vis=hidden[q].any(1)
    sk=item('skins',c['skin'])['material']; n=normals(B,q)
    parts.insert(0,('skin',split(B,n,W,q[vis],quv[vis],BA['uvs'].reshape(-1,2)),dict(tex=sk.get('bare') if c.get('bare') else sk['diffuse'],color=c.get('tint','#ffffff'),alpha='opaque',ds=False,rough=.55,size=1024)))
    dm=np.ones(len(B),bool)
    ey=item('eyes',c['eyes'])['material']; parts.append(('eyes',fit(CAT['eyeMesh'],B,dm),dict(tex=ey['diffuse'],color='#ffffff',alpha='mask',ds=False,rough=.08,size=512)))
    for kind,i in (('eyebrows',c.get('brow','eyebrow001')),('eyelashes','eyelashes01')):
        it=item(kind,i); parts.append((kind,fit(it['file'],B,dm),dict(tex=it['material']['diffuse'],color=c.get('browcol','#ffffff'),alpha='blend',ds=True,rough=.8,size=256)))
    lo=min(d['p'][:,1].min() for _,d,_ in parts); off=np.array([0,-lo,0])
    J={k:(np.mean(B[v],0)+off)/10 for k,v in BM['joints'].items()}
    head=np.array([J[BONES[BI[k]]['head']] for k in KEEP])
    par=[]
    for k in KEEP:
        pn=BONES[BI[k]]['parent']; par.append(-1 if pn is None else KI[kept(pn)])
    # ---- GLB
    bufs=[];views=[];acc=[]
    def view(b,tgt=None):
        o=sum(len(x) for x in bufs); pad=(-len(b))%4; bufs.append(b+b'\0'*pad); v=dict(buffer=0,byteOffset=o,byteLength=len(b)); 
        if tgt: v['target']=tgt
        views.append(v); return len(views)-1
    def ac(x,ct,ty,tgt=None,norm=False,mm=False):
        d=dict(bufferView=view(x.tobytes(),tgt),componentType=ct,count=len(x) if x.ndim>1 else x.size,type=ty)
        if norm:d['normalized']=True
        if mm:d['min']=[float(v) for v in x.min(0)];d['max']=[float(v) for v in x.max(0)]
        acc.append(d); return len(acc)-1
    images=[];tex=[];mats=[];prims=[]; tri_=0
    def addtex(name,size,alpha,q=84,mix=None):
        images.append(dict(bufferView=view(img(name,size,alpha,q=q,mix=mix)),mimeType='image/webp')); tex.append(dict(sampler=0,extensions=dict(EXT_texture_webp=dict(source=len(images)-1)))); return len(tex)-1
    for name,d,m in parts:
        w=d['w']; ix=np.argsort(-w,axis=1)[:,:4]; ww=np.take_along_axis(w,ix,1); ww=ww/ww.sum(1,keepdims=True)
        wi=np.round(ww*255).astype(int); wi[:,0]+=255-wi.sum(1)
        ni=np.concatenate([np.round(d['n']*127),np.zeros((len(w),1))],1).astype(np.int8)
        t=d['t'].astype('<u2' if len(w)<65536 else '<u4'); tri_+=len(t)
        at=dict(POSITION=ac(((d['p']+off)/10).astype('<f4'),5126,'VEC3',34962,mm=True),NORMAL=ac(ni,5120,'VEC3',34962,True),TEXCOORD_0=ac(d['uv'].astype('<f4'),5126,'VEC2',34962),JOINTS_0=ac(ix.astype('u1'),5121,'VEC4',34962),WEIGHTS_0=ac(wi.astype('u1'),5121,'VEC4',34962,True))
        views[acc[at['NORMAL']]['bufferView']]['byteStride']=4
        mt=dict(name=name,pbrMetallicRoughness=dict(baseColorTexture=dict(index=addtex(m['tex'],m['size'],m['alpha']!='opaque',mix=m.get('mix'))),baseColorFactor=lin(m['color'])+[1],metallicFactor=0,roughnessFactor=m['rough']),doubleSided=m['ds'],alphaMode=m['alpha'].upper())
        if m['alpha']=='mask': mt['alphaCutoff']=.45
        if m.get('normal'): mt['normalTexture']=dict(index=addtex(m['normal'],1024,False,80))
        mats.append(mt); prims.append(dict(attributes=at,indices=ac(t.ravel(),5123 if t.dtype==np.dtype('<u2') else 5125,'SCALAR',34963),material=len(mats)-1))
    ibm=np.tile(np.eye(4),(len(KEEP),1,1)); ibm[:,:3,3]=-head; ibm=ibm.transpose(0,2,1).astype('<f4').reshape(-1,16)
    nodes=[dict(name=k.replace('.','_'),translation=[float(x) for x in (head[i]-(head[par[i]] if par[i]>=0 else 0))]) for i,k in enumerate(KEEP)]
    for i,p in enumerate(par):
        if p>=0: nodes[p].setdefault('children',[]).append(i)
    skin=dict(joints=list(range(len(KEEP))),inverseBindMatrices=ac(ibm,5126,'MAT4'),skeleton=0)
    ex=lambda k:[round(float(x),4) for x in J[k]]
    top=float(max(d['p'][:,1].max() for n_,d,_ in parts if n_=='skin')+off[1])/10
    nodes+= [dict(name='mesh',mesh=0,skin=0),dict(name=c['id'],children=[0,len(KEEP)],extras=dict(top=top,eyeL=ex('eye.L____head'),eyeR=ex('eye.R____head'),handL=ex('wrist.L____tail'),handR=ex('wrist.R____tail')))]
    g=dict(asset=dict(version='2.0',generator='clued0 build_characters'),extensionsUsed=['EXT_texture_webp','KHR_mesh_quantization'],extensionsRequired=['EXT_texture_webp','KHR_mesh_quantization'],scene=0,scenes=[dict(nodes=[len(nodes)-1])],nodes=nodes,skins=[skin],meshes=[dict(primitives=prims)],materials=mats,textures=tex,images=images,samplers=[dict(magFilter=9729,minFilter=9987,wrapS=10497,wrapT=10497)],accessors=acc,bufferViews=views,buffers=[dict(byteLength=sum(map(len,bufs)))])
    js=json.dumps(g,separators=(',',':')).encode(); js+=b' '*((-len(js))%4); bn=b''.join(bufs)
    os.makedirs(OUT,exist_ok=True); f=f"{OUT}/{c['id']}.glb"
    open(f,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(js)+len(bn))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(bn),b'BIN\0')+bn)
    print(c['id'],tri_,'tris',os.path.getsize(f)//1024,'KB','alto',round(top,2))
if __name__=='__main__':
    from cast import CAST
    for c in CAST:
        if len(sys.argv)<4 or c['id'] in sys.argv[3:]: build(c)
