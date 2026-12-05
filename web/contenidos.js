/* =====================================================================
   ÁGORA · Gemelo digital · ARCHIVO DE CONTENIDOS
   ---------------------------------------------------------------------
   Este es el único archivo que necesitáis tocar para cambiar textos,
   paradas, distribuciones y piezas. No hace falta saber programar:
   cambiad lo que hay entre comillas y guardad. Respetad comas y llaves.
   Los textos actuales son DE EJEMPLO: revisadlos y ajustadlos.
   ===================================================================== */
window.AGORA = {

  proyecto: {
    nombre: "ÁGORA",
    subtitulo: "Gemelo digital del vagón cultural",
    ruta: "Eje Atlántico (ruta de ejemplo)",
    horaSalida: "10:00",
    aforoVagon: 40          // visitantes a la vez en el vagón cultural
  },

  /* ---------------------------------------------------------------
     MODELO 3D
     Si dejáis los .glb en la carpeta "modelos" con estos nombres, la
     web los carga sola (solo funciona publicada o con servidor local).
     Si no existen, se usa el vagón generado con vuestras medidas.
     También se puede cargar un .glb con el botón "Cargar modelo".
     --------------------------------------------------------------- */
  modelo: {
    carcasa: "modelos/vagon.glb",   // carcasa + suelo + techo (+ módulos si queréis)
    distribuciones: {               // opcional: solo los módulos de cada distribución
      estandar: "modelos/modulos_estandar.glb",
      evento: "modelos/modulos_evento.glb",
      vacio: ""
    }
  },

  /* ---------------------------------------------------------------
     RUTA: minuto de llegada de cada parada desde la salida.
     "ficha" = módulo que se ilumina y se narra unos minutos antes.
     --------------------------------------------------------------- */
  avisoMinutosAntes: 20,
  paradaMinutos: 2,       // tiempo detenido en cada estación
  velocidadMaxima: 220,   // km/h
  paradas: [
    { nombre: "A Coruña",     minuto: 0,  lat: 43.353, lon: -8.409, ficha: "MOD_01" },
    { nombre: "Santiago",     minuto: 30, lat: 42.871, lon: -8.545, ficha: "MOD_02" },
    { nombre: "Vilagarcía",   minuto: 55, lat: 42.596, lon: -8.766, ficha: "MOD_04" },
    { nombre: "Pontevedra",   minuto: 70, lat: 42.421, lon: -8.635, ficha: "MOD_05" },
    { nombre: "Vigo-Urzáiz",  minuto: 92, lat: 42.236, lon: -8.716, ficha: "MOD_06" }
  ],
  // Puntos de interés al paso (sin parada): se narran justo al pasar.
  puntosInteres: [
    { nombre: "Hórreos del valle del Ulla", minuto: 42, ficha: "MOD_03" }
  ],

  /* ---------------------------------------------------------------
     FICHAS DE LOS MÓDULOS EXPOSITIVOS
     id: debe coincidir con el nombre del módulo en Fusion/Blender
         (MOD_01_horreo, MOD_02..., la web mira solo "MOD_01").
     maqueta: forma de la maqueta de prueba (horreo, torre, catedral,
         batea, cruceiro, isla, gaita, grua, pantalla).
     imagen / audio: rutas opcionales (p. ej. "media/horreo.jpg",
         "media/horreo.mp3"). Sin audio, la web lee el texto en voz alta.
     --------------------------------------------------------------- */
  fichas: [
    { id: "MOD_01", titulo: "Torre de Hércules", maqueta: "torre",
      lugar: "A Coruña",
      texto: "Faro romano levantado en el siglo I o II y todavía en funcionamiento. Es el faro romano en uso más antiguo del mundo y Patrimonio de la Humanidad desde 2009. Su fachada actual es neoclásica, de finales del siglo XVIII, y envuelve la torre original.",
      imagen: "", audio: "" },
    { id: "MOD_02", titulo: "Catedral de Santiago", maqueta: "catedral",
      lugar: "Santiago de Compostela",
      texto: "Meta del Camino de Santiago y uno de los grandes templos románicos de Europa. En su interior se conserva el Pórtico de la Gloria, obra del Maestro Mateo terminada en 1188. En unos minutos llegaremos a la estación de Santiago.",
      imagen: "", audio: "" },
    { id: "MOD_03", titulo: "El hórreo", maqueta: "horreo",
      lugar: "Galicia rural",
      texto: "Granero elevado sobre pies de piedra para proteger el maíz y el cereal de la humedad y de los roedores. Las losas que separan los pies de la cámara, los tornarratos, impiden que suban los animales. Mirad por la ventana: en este tramo aparecen junto a las casas.",
      imagen: "", audio: "" },
    { id: "MOD_04", titulo: "Las bateas de Arousa", maqueta: "batea",
      lugar: "Ría de Arousa",
      texto: "Plataformas flotantes de madera de las que cuelgan cuerdas donde crece el mejillón. La ría de Arousa concentra buena parte de la producción europea. Nos acercamos a Vilagarcía, puerta de la ría.",
      imagen: "", audio: "" },
    { id: "MOD_05", titulo: "Cruceiros de piedra", maqueta: "cruceiro",
      lugar: "Pontevedra",
      texto: "Cruces de granito talladas que marcan cruces de caminos, iglesias y lugares de memoria. Suelen mostrar a Cristo por una cara y a la Virgen por la otra. Pontevedra conserva un casco histórico de piedra lleno de ellos.",
      imagen: "", audio: "" },
    { id: "MOD_06", titulo: "Islas Cíes", maqueta: "isla",
      lugar: "Vigo",
      texto: "Archipiélago a la entrada de la ría de Vigo, parte del Parque Nacional de las Islas Atlánticas de Galicia. Dunas, acantilados y aguas transparentes. Final de trayecto: Vigo.",
      imagen: "", audio: "" },
    { id: "MOD_07", titulo: "La gaita gallega", maqueta: "gaita",
      lugar: "Música tradicional",
      texto: "Instrumento de viento con un fol o bolsa de aire, un puntero para la melodía y un roncón que da la nota grave continua. Pulsad para escuchar su historia en la mesa interactiva.",
      imagen: "", audio: "" },
    { id: "MOD_08", titulo: "Estación recreativa", maqueta: "grua",
      lugar: "Zona de juego",
      texto: "Máquina de garra adaptada al tren: un control electrónico mantiene constante la fuerza de agarre aunque el vagón acelere o frene, y un bloqueo impide que la garra oscile durante la marcha.",
      imagen: "", audio: "" }
  ],

  /* ---------------------------------------------------------------
     DISTRIBUCIONES (para el vagón generado; con GLB propio se usan
     los archivos de "modelo.distribuciones").
     Posición en la rejilla a 45°: i = a lo largo del tren (cada 1 =
     350 mm, 0 = centro del vagón), j = a lo ancho (±3 = junto a la
     pared, ±2 = un paso hacia el pasillo). i y j deben ser ambos
     pares o ambos impares.
     paneles: tabiques a 45° tipo válvula de Tesla (i del arranque en
     la pared, lado +1 izquierda / -1 derecha).
     --------------------------------------------------------------- */
  distribuciones: [
    { id: "estandar", nombre: "Exposición estándar",
      modulos: [
        { id: "MOD_01", i: -25, j:  3 }, { id: "MOD_02", i: -15, j: -3 },
        { id: "MOD_03", i:  -7, j:  3 }, { id: "MOD_04", i:   3, j: -3 },
        { id: "MOD_05", i:  11, j:  3 }, { id: "MOD_06", i:  21, j: -3 },
        { id: "MOD_07", i: -21, j:  3, tipo: "mesa" }, { id: "MOD_08", i: 25, j: -3, tipo: "grua" }
      ],
      paneles: [ -29, -19, -12, -4, 6, 14, 22 ].map((i, k) => ({ i, lado: k % 2 ? -1 : 1 })),
      bancos: [ { i: -11, j: -3 }, { i: 15, j: 3 } ] },

    { id: "evento", nombre: "Evento / grupo escolar",
      modulos: [
        { id: "MOD_01", i: -25, j:  3 }, { id: "MOD_02", i: -25, j: -3 },
        { id: "MOD_07", i:  25, j:  3, tipo: "mesa" }, { id: "MOD_08", i: 25, j: -3, tipo: "grua" }
      ],
      paneles: [ { i: -29, lado: 1 }, { i: 20, lado: -1 } ],
      bancos: [ -9, -5, -1, 3, 7, 11 ].flatMap(i => [ { i, j: 3 }, { i: i + 2, j: -3 } ]) },

    { id: "vacio", nombre: "Vacío (mantenimiento)", modulos: [], paneles: [], bancos: [] }
  ],

  /* ---------------------------------------------------------------
     PIEZAS PARA EL MANTENIMIENTO PREDICTIVO (datos inventados)
     --------------------------------------------------------------- */
  usoHorasDia: 14,
  // clave: une la pieza con su elemento en el 3D (capa Materiales de gestión). No la cambiéis si no cambiáis el modelo.
  piezas: [
    { clave: "tapiceria", nombre: "Tapicería de bancos",       vidaHoras: 9000,  horasUso: 6100 },
    { clave: "pantallas", nombre: "Pantallas táctiles",        vidaHoras: 30000, horasUso: 27400 },
    { clave: "focos",     nombre: "Focos del raíl 48 V",       vidaHoras: 50000, horasUso: 12800 },
    { clave: "baldosas",  nombre: "Baldosas del pasillo",      vidaHoras: 20000, horasUso: 18900 },
    { clave: "sensores",  nombre: "Sensores de CO₂",           vidaHoras: 40000, horasUso: 9000 },
    { clave: "garra",     nombre: "Garra estación recreativa", vidaHoras: 6000,  horasUso: 4300 }
  ]
};
