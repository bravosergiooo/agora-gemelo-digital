// Simulación del viaje y de los sensores IoT (todo inventado con reglas sencillas).

export class Viaje {
  constructor(cfg) {
    this.cfg = cfg;
    this.paradas = cfg.paradas;
    this.parada = cfg.paradaMinutos ?? 2;
    this.vmax = cfg.velocidadMaxima ?? 220;
    this.fin = this.paradas[this.paradas.length - 1].minuto;
    this.t = 0;
    this.eventos = this.calcularEventos();
    this.siguienteEvento = 0;
  }
  llegada(k) { return this.paradas[k].minuto; }
  salida(k) { return k === 0 ? this.paradas[0].minuto + 1 : this.paradas[k].minuto + this.parada; }

  calcularEventos() {
    const ev = [], aviso = this.cfg.avisoMinutosAntes ?? 20;
    this.paradas.forEach((p, k) => {
      if (k > 0) {
        ev.push({ t: p.minuto, tipo: 'llegada', parada: p, k });
        const tAviso = Math.max(this.salida(k - 1) + 0.5, p.minuto - aviso);
        if (p.ficha) ev.push({ t: tAviso, tipo: 'aviso', parada: p, k, ficha: p.ficha, faltan: Math.round(p.minuto - tAviso) });
      }
      if (k < this.paradas.length - 1) ev.push({ t: this.salida(k), tipo: 'salida', parada: p, k });
    });
    (this.cfg.puntosInteres || []).forEach(p => ev.push({ t: p.minuto, tipo: 'poi', poi: p, ficha: p.ficha }));
    return ev.sort((a, b) => a.t - b.t);
  }

  // Estado del tren en el minuto t
  estado(t = this.t) {
    const P = this.paradas;
    for (let k = 0; k < P.length; k++) {
      const a = this.llegada(k), d = k === P.length - 1 ? Infinity : this.salida(k);
      if (t >= a && t < d) return { enEstacion: true, k, v: 0, lat: P[k].lat, lon: P[k].lon, prox: P[k + 1] || null, faltan: P[k + 1] ? P[k + 1].minuto - t : 0, actual: P[k] };
      if (k < P.length - 1 && t >= d && t < this.llegada(k + 1)) {
        const a1 = this.llegada(k + 1), s = (t - d) / (a1 - d);
        const r = Math.min(1, s / 0.12, (1 - s) / 0.12);
        const v = this.vmax * (r * r * (3 - 2 * r));
        return { enEstacion: false, k, v, s, lat: P[k].lat + (P[k + 1].lat - P[k].lat) * s, lon: P[k].lon + (P[k + 1].lon - P[k].lon) * s, prox: P[k + 1], faltan: a1 - t, actual: null };
      }
    }
    const u = P[P.length - 1];
    return { enEstacion: true, k: P.length - 1, v: 0, lat: u.lat, lon: u.lon, prox: null, faltan: 0, actual: u };
  }

  // Avanza el reloj y devuelve los eventos ocurridos
  avanzar(dt) {
    const t0 = this.t;
    this.t = Math.min(this.fin, this.t + dt);
    const salen = [];
    while (this.siguienteEvento < this.eventos.length && this.eventos[this.siguienteEvento].t <= this.t) {
      const e = this.eventos[this.siguienteEvento++];
      if (e.t > t0 || t0 === 0) salen.push(e);
    }
    return salen;
  }

  saltar(t) {
    this.t = Math.max(0, Math.min(this.fin, t));
    this.siguienteEvento = this.eventos.findIndex(e => e.t > this.t);
    if (this.siguienteEvento < 0) this.siguienteEvento = this.eventos.length;
  }
}

// Sensores del vagón: ocupación, CO2, temperatura, humedad, consumo
export class Sensores {
  constructor(cfg) {
    this.aforo = cfg.proyecto?.aforoVagon ?? 40;
    this.ocupacion = 4; this.objetivo = 6;
    this.co2 = 450; this.temp = 21.8; this.hum = 44;
    this.ventReforzada = false; this.ventAuto = false;
    this.perfil = 'dia'; this.intensidad = 1;
    this.hist = { co2: [], ocu: [], temp: [], kw: [], luz: [] };
    this.acum = 0;
    // Objetivos de ocupación tras cada parada (proporción del aforo)
    this.tras = [0.35, 0.8, 0.6, 0.9, 0];
  }
  trasParada(k, final) {
    const p = final ? 0 : (this.tras[k] ?? 0.5);
    this.objetivo = Math.round(this.aforo * p * (0.85 + Math.random() * 0.3));
    if (final) this.objetivo = 0;
  }
  paso(dt, estado) {
    // dt en minutos de viaje
    const tasa = estado.enEstacion ? 0.5 : 0.18;
    this.ocupacion += (this.objetivo - this.ocupacion) * Math.min(1, tasa * dt);
    const occ = this.ocupacion;
    const vent = this.ventReforzada ? 0.6 : 0.22;
    const gen = 3.3;
    this.co2 += (occ * gen - (this.co2 - 420) * vent) * dt + (Math.random() - 0.5) * 2;
    const tObj = 21.6 + occ * 0.035 - (this.ventReforzada ? 0.4 : 0) + (estado.enEstacion ? 0.3 : 0);
    this.temp += (tObj - this.temp) * Math.min(1, 0.08 * dt) + (Math.random() - 0.5) * 0.01;
    const hObj = 42 + occ * 0.18;
    this.hum += (hObj - this.hum) * Math.min(1, 0.1 * dt) + (Math.random() - 0.5) * 0.05;
    this.acum += dt;
    if (this.acum >= 1) {
      this.acum = 0;
      for (const [k, v] of [['co2', this.co2], ['ocu', occ], ['temp', this.temp], ['kw', this.consumo()], ['luz', this.luz()]]) { this.hist[k].push(v); if (this.hist[k].length > 90) this.hist[k].shift(); }
    }
  }
  // Consumo de la iluminación (raíles de 48 V y focos), según la escena y el regulador de intensidad
  luz() {
    const base = { dia: 1.8, noche: 1.1, calma: 0.8 }[this.perfil] ?? 1.5;
    return base * (0.25 + 0.75 * this.intensidad);
  }
  consumo() {
    return this.luz() + 2.4 + (this.ventReforzada ? 1.1 : 0) + this.ocupacion * 0.01;
  }
}
