"""Lector de los paquetes de datos MakeHuman (CC0) distribuidos en npm como `ara3d-data`."""
import gzip, struct, json, numpy as np
T={'Uint32Array':'<u4','Float32Array':'<f4','Uint8Array':'u1','Uint16Array':'<u2','Int16Array':'<i2','Int8Array':'i1','Int32Array':'<i4'}
def load(f):
    r=gzip.open(f).read(); n=struct.unpack('<I',r[4:8])[0]; h=json.loads(r[8:8+n]); o=8+n
    return h['meta'],{a['name']:np.frombuffer(r,T[a['type']],a['length'],o+a['offset']).copy() for a in h['arrays']}
