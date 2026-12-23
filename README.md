# Medianoche en Villa Umbría

Juego de deducción en 3D para el navegador, de 2 a 6 detectives. Usa la mecánica clásica de averiguar quién, con qué y dónde. Los personajes, la villa, el tablero, las cartas y los sonidos son propios.

## Cómo jugar

- **Con amigos:** una persona pulsa «Jugar con amigos» y los demás escanean el QR o escriben las cuatro letras. Cada cual ve solo sus cartas.
- **Con una tele u ordenador de tablero:** abre la sala en la pantalla grande sin elegir personaje. Los móviles hacen de mando si eligen «Plano 2D» en Ajustes.
- **En un solo dispositivo:** «Jugar en este dispositivo». Una cortina avisa de cuándo hay que pasarlo.
- **Solo:** añade rivales automáticos. Los tres niveles juegan de forma distinta: el despistado olvida cartas, el normal deduce y el implacable elige las preguntas que más le acercan a la solución.

Durante la partida puedes soltar frases con el botón del bocadillo y pulsar «Acelerar» para pasar rápido las escenas.

La sala vive en el navegador del anfitrión: no cierres esa pestaña. Si se recarga, ofrece seguir la partida.

## Ponerlo en marcha

Es una web estática sin compilación.

- **Alojamiento estático** (GitHub Pages, Vercel, Netlify…): sube la carpeta tal cual. Los dispositivos se conectan por WebRTC con el servicio público de PeerJS.
- **Red de casa o servidor propio:** `npm install && npm start` y abre `http://IP-DEL-ORDENADOR:8080`. Usa su propio retransmisor, sin servicios externos.

## Desarrollo

- `npm test`: reglas, privacidad de las cartas y 400 partidas automáticas completas.
- `js/engine.js` reglas · `js/stage.js` escenas y cámara · `js/villa.js` y `js/props.js` decorado · `js/people.js` personajes · `js/blood.js` sangre · `js/net.js` conexión · `js/app.js` interfaz.
- `tools/build_characters.py` genera `assets/chars/*.glb`.

## Créditos

- Cuerpos y ropa base: datos de MakeHuman (CC0), a través del paquete `ara3d-data`.
- [three.js](https://threejs.org) (MIT), [PeerJS](https://peerjs.com) (MIT), qrcode-generator (MIT).
- Tipografías Federo y Alegreya Sans (SIL Open Font License).
