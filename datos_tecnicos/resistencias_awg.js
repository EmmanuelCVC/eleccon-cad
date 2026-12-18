/* ============================================================================
 * ELECCON CAD — DATOS TÉCNICOS: RESISTENCIAS DE CONDUCTORES AWG / kcmil
 * ============================================================================
 * Fuente base : NEC Capítulo 9, Tabla 9 (Resistencia AC a 60 Hz y 75 °C)
 * Unidades    : Ohmios por kilómetro (Ω/km)
 * Fórmula ΔV% : ΔV(%) = (0.2 · L[m] · P[W] · R[Ω/km]) / (V² · cosθ)
 *
 * Cómo editar este archivo:
 *  - Puedes modificar cualquier valor numérico en Ω/km (usa punto decimal).
 *  - Cada calibre define 3 tipos de canalización:
 *      pvc   : Ducto PVC / no metálico
 *      steel : Ducto de acero (EMT, IMC, RMC, rígido)
 *      al    : Ducto de aluminio
 *  - También puedes escribir un solo número (ej. '12': 6.6) si deseas aplicar
 *    el mismo valor a cualquier canalización.
 *  - Puedes agregar nuevos calibres (ej. '16', '18', etc.) siguiendo el formato.
 *  - Guarda el archivo y recarga la tabla desde el Calculador de Cable (o F5).
 * ============================================================================ */

(function (root) {
  root.ELECCON_RESISTENCIAS_AWG = {
    meta: {
      norma: 'NEC Capítulo 9, Tabla 9 (60 Hz, 75 °C)',
      unidades: 'ohm/km',
      temperaturaC: 75,
      frecuenciaHz: 60,
      actualizado: '2026-12-15'
    },

    // Conductores de Cobre (Cu) sin recubrimiento — R en Ω/km
    cu: {
      '14':   { pvc: 10.2,  steel: 10.2,  al: 10.2  },
      '12':   { pvc: 6.6,   steel: 6.6,   al: 6.6   },
      '10':   { pvc: 3.9,   steel: 3.9,   al: 3.9   },
      '8':    { pvc: 2.56,  steel: 2.56,  al: 2.56  },
      '6':    { pvc: 1.61,  steel: 1.61,  al: 1.61  },
      '4':    { pvc: 1.02,  steel: 1.02,  al: 1.02  },
      '3':    { pvc: 0.82,  steel: 0.82,  al: 0.82  },
      '2':    { pvc: 0.62,  steel: 0.66,  al: 0.66  },
      '1':    { pvc: 0.49,  steel: 0.52,  al: 0.52  },
      '1/0':  { pvc: 0.39,  steel: 0.39,  al: 0.43  },
      '2/0':  { pvc: 0.33,  steel: 0.33,  al: 0.33  },
      '3/0':  { pvc: 0.253, steel: 0.259, al: 0.269 },
      '4/0':  { pvc: 0.203, steel: 0.207, al: 0.220 },
      '250':  { pvc: 0.171, steel: 0.177, al: 0.187 },
      '300':  { pvc: 0.144, steel: 0.148, al: 0.161 },
      '350':  { pvc: 0.125, steel: 0.131, al: 0.141 },
      '400':  { pvc: 0.108, steel: 0.115, al: 0.125 },
      '500':  { pvc: 0.089, steel: 0.095, al: 0.105 },
      '600':  { pvc: 0.075, steel: 0.082, al: 0.092 },
      '750':  { pvc: 0.062, steel: 0.069, al: 0.079 },
      '1000': { pvc: 0.049, steel: 0.059, al: 0.062 }
    },

    // Conductores de Aluminio (Al) — R en Ω/km
    al: {
      '12':   { pvc: 10.5,  steel: 10.5,  al: 10.5  },
      '10':   { pvc: 6.6,   steel: 6.6,   al: 6.6   },
      '8':    { pvc: 4.3,   steel: 4.3,   al: 4.3   },
      '6':    { pvc: 2.66,  steel: 2.66,  al: 2.66  },
      '4':    { pvc: 1.67,  steel: 1.67,  al: 1.67  },
      '3':    { pvc: 1.31,  steel: 1.31,  al: 1.31  },
      '2':    { pvc: 1.05,  steel: 1.05,  al: 1.05  },
      '1':    { pvc: 0.82,  steel: 0.85,  al: 0.85  },
      '1/0':  { pvc: 0.66,  steel: 0.66,  al: 0.69  },
      '2/0':  { pvc: 0.52,  steel: 0.52,  al: 0.52  },
      '3/0':  { pvc: 0.43,  steel: 0.43,  al: 0.43  },
      '4/0':  { pvc: 0.33,  steel: 0.33,  al: 0.36  },
      '250':  { pvc: 0.279, steel: 0.282, al: 0.295 },
      '300':  { pvc: 0.233, steel: 0.236, al: 0.249 },
      '350':  { pvc: 0.200, steel: 0.207, al: 0.217 },
      '400':  { pvc: 0.177, steel: 0.180, al: 0.194 },
      '500':  { pvc: 0.141, steel: 0.148, al: 0.157 },
      '600':  { pvc: 0.118, steel: 0.125, al: 0.135 },
      '750':  { pvc: 0.095, steel: 0.102, al: 0.112 },
      '1000': { pvc: 0.075, steel: 0.082, al: 0.089 }
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
