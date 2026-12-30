/**
 * Casos de referencia del motor, recalculados a mano (calculadora, fuera del código) a partir de los
 * textos oficiales citados en params-2026.json. Tolerancia: céntimo de euro o 1e-6 €/kWh.
 */
import { describe, it, expect, vi } from 'vitest';
import {
  impuestosDelDia, conImpuestos, periodo, esDiaValle, diaConImpuestos, resumen, mejorBloque, costeTramo, mejorInicio, porReloj, horasEstimadas, buscarInicio, tramo,
  perfilEstimado, diaOEstimado, factura, financiacionBonoAnual, reguladoEnergia, potenciaRegulada, potenciaPeriodo, REGULADOS,
  sceLavadora, kwhLavadora, specLavavajillas, kwhLavavajillas, secHorno, kwhHorno, recarga,
  umbralRenta, categoria, limiteKwh, descuento, HISTORICO, P,
} from './index';

describe('impuestos del día', () => {
  it('octubre de 2026: tipos generales (IVA 21 %, impuesto eléctrico 5,11269632 %)', () => {
    const i = impuestosDelDia('2026-10-15', 4.6);
    expect(i.iva).toBe(0.21);
    expect(i.iee).toBeCloseTo(0.0511269632, 10);
    expect(i.rebaja).toBe(false);
  });
  it('RDL 7/2026: del 22 de marzo al 31 de mayo, IVA 10 % por debajo de 10 kW e impuesto eléctrico 0,5 %', () => {
    expect(impuestosDelDia('2026-03-21', 4.6).iva).toBe(0.21);
    const a = impuestosDelDia('2026-04-10', 4.6);
    expect([a.iva, a.iee, a.rebaja]).toEqual([0.1, 0.005, true]);
    // « inferior a 10 kW »: exactamente 10 kW queda al 21 %
    expect(impuestosDelDia('2026-04-10', 10).iva).toBe(0.21);
    // salvo para el vulnerable severo con bono social, sea cual sea la potencia (art. 42)
    expect(impuestosDelDia('2026-04-10', 10, 'peninsula', undefined, true).iva).toBe(0.1);
    expect(impuestosDelDia('2026-06-01', 4.6).iva).toBe(0.21);
  });
  it('RDL 25/2026: noviembre depende del IPC de septiembre (+11,4 %, sin rebaja); diciembre pendiente del IPC de octubre', () => {
    const ipc = [{ mes: '2026-09', variacion: 11.4 }];
    expect(impuestosDelDia('2026-11-10', 4.6, 'peninsula', ipc).iva).toBe(0.21);
    const alta = impuestosDelDia('2026-11-10', 10, 'peninsula', [{ mes: '2026-09', variacion: 16 }]);
    expect([alta.iva, alta.iee, alta.rebaja]).toEqual([0.1, 0.005, true]); // « inferior o igual a 10 kW »
    expect(impuestosDelDia('2026-12-05', 4.6, 'peninsula', ipc).pendiente).toBe('2026-10');
  });
  it('RDL 25/2026, arts. 19 y 21: diciembre depende del IPC de octubre (INE, publicado en noviembre)', () => {
    // « supera en más de un 15 por ciento »: 15,0 no basta, 15,1 sí.
    const sin = impuestosDelDia('2026-12-05', 4.6, 'peninsula', [{ mes: '2026-10', variacion: 15 }]);
    expect([sin.iva, sin.iee, sin.rebaja, sin.pendiente]).toEqual([0.21, 0.0511269632, false, undefined]);
    const con = impuestosDelDia('2026-12-05', 4.6, 'peninsula', [{ mes: '2026-10', variacion: 15.1 }]);
    expect([con.iva, con.iee, con.rebaja]).toEqual([0.1, 0.005, true]);
    // IVA rebajado « inferior o igual a 10 kW »; por encima, IVA general pero impuesto eléctrico rebajado.
    expect(impuestosDelDia('2026-12-31', 10, 'peninsula', [{ mes: '2026-10', variacion: 20 }]).iva).toBe(0.1);
    const alto = impuestosDelDia('2026-12-31', 10.1, 'peninsula', [{ mes: '2026-10', variacion: 20 }]);
    expect([alto.iva, alto.iee]).toEqual([0.21, 0.005]);
    // El IPC de septiembre no decide diciembre (ni el de octubre noviembre).
    expect(impuestosDelDia('2026-12-05', 4.6, 'peninsula', [{ mes: '2026-09', variacion: 30 }]).pendiente).toBe('2026-10');
    expect(impuestosDelDia('2026-11-30', 4.6, 'peninsula', [{ mes: '2026-09', variacion: 11.4 }, { mes: '2026-10', variacion: 30 }]).rebaja).toBe(false);
    // Mientras el INE no publique octubre: tipos generales, marcados como pendientes.
    const pend = impuestosDelDia('2026-12-05', 4.6, 'peninsula', []);
    expect([pend.iva, pend.iee, pend.pendiente]).toEqual([0.21, 0.0511269632, '2026-10']);
    // Precio con la rebaja: 203,15 €/MWh × 1,005 × 1,10 = 0,224582 €/kWh.
    expect(conImpuestos(203.15, con)).toBeCloseTo(0.224582, 6);
    // El 1 de enero de 2027 ya no hay periodo fiscal 2026: tipos generales.
    expect(impuestosDelDia('2027-01-01', 4.6, 'peninsula', [{ mes: '2026-10', variacion: 30 }]).rebaja).toBe(false);
  });
  it('IPC real del INE en el archivo: noviembre sin rebaja (septiembre +11,4 %)', () => {
    const i = impuestosDelDia('2026-11-10', 4.6);
    expect([i.iva, i.rebaja, i.pendiente]).toEqual([0.21, false, undefined]);
  });
  it('Ceuta y Melilla: IPSI del 1 % en lugar del IVA, impuesto eléctrico y sus rebajas igual', () => {
    for (const r of ['ceuta', 'melilla'] as const) {
      const c = impuestosDelDia('2026-10-15', 4.6, r);
      expect([c.indirecto, c.iva, c.iee]).toEqual(['IPSI', 0.01, 0.0511269632]);
      const a = impuestosDelDia('2026-04-10', 4.6, r); // RDL 7/2026: el IVA rebajado no existe allí, el impuesto eléctrico sí baja
      expect([a.iva, a.iee]).toEqual([0.01, 0.005]);
      const d = impuestosDelDia('2026-12-05', 4.6, r, [{ mes: '2026-10', variacion: 16 }]);
      expect([d.iva, d.iee]).toEqual([0.01, 0.005]);
    }
    // 182,57 €/MWh (columna CYM, 15/10/2026 10-11 h) × 1,0511269632 × 1,01 = 0,193823 €/kWh
    expect(conImpuestos(182.57, impuestosDelDia('2026-10-15', 4.6, 'ceuta'))).toBeCloseTo(0.193823, 6);
  });
  it('Canarias: IGIC al 0 % en la vivienda hasta 10 kW', () => {
    const c = impuestosDelDia('2026-10-15', 4.6, 'canarias');
    expect([c.indirecto, c.iva]).toEqual(['IGIC', 0]);
  });
  it('precio con impuestos: 203,15 €/MWh → 0,258379 €/kWh (× 1,0511269632 × 1,21)', () => {
    expect(conImpuestos(203.15, impuestosDelDia('2026-10-15'))).toBeCloseTo(0.258379, 6);
  });
  it('mínimo del impuesto eléctrico (1 €/MWh) con el tipo rebajado: 150 €/MWh en abril → 0,1661 €/kWh', () => {
    expect(conImpuestos(150, impuestosDelDia('2026-04-10', 4.6))).toBeCloseTo(0.1661, 6);
  });
});

describe('periodos 2.0TD (Circular 3/2020)', () => {
  it('laborable: punta 10-14 y 18-22, llano 8-10, 14-18 y 22-24, valle 0-8', () => {
    expect(['2026-10-15'].flatMap((f) => [7, 8, 10, 14, 18, 22].map((h) => periodo(f, h)))).toEqual(['P3', 'P2', 'P1', 'P2', 'P1', 'P2']);
  });
  it('fin de semana y festivo nacional de fecha fija (12 de octubre): todo el día en valle', () => {
    expect(esDiaValle('2026-10-17')).toBe(true);
    expect(esDiaValle('2026-10-12')).toBe(true);
    expect(periodo('2026-10-12', 11)).toBe('P3');
  });
  it('los peajes y cargos que publica Red Eléctrica (TEUPCB) cuadran con el periodo y los valores BOE de 2026 en cada hora', () => {
    const dias = Object.entries(HISTORICO).filter(([f]) => f >= '2026-01-01' && f <= '2026-12-31');
    expect(dias.length).toBeGreaterThan(200);
    let n = 0;
    for (const [f, d] of dias) for (const x of diaConImpuestos(f, d)) { expect(Math.abs(x.regulado - reguladoEnergia(REGULADOS[2026])[x.periodo])).toBeLessThan(0.00002); n++; }
    expect(n).toBeGreaterThan(4000);
  });
  it('Ceuta y Melilla: punta 11-15 y 19-23, llano 8-11, 15-19 y 23-24 (Circular 3/2020, art. 7.3)', () => {
    expect([7, 8, 10, 11, 14, 15, 19, 22, 23].map((h) => periodo('2026-10-15', h, 'ceuta'))).toEqual(['P3', 'P2', 'P2', 'P1', 'P1', 'P2', 'P1', 'P1', 'P2']);
    expect(periodo('2026-10-17', 12, 'melilla')).toBe('P3');
  });
  it('la columna TEUCYM de Red Eléctrica cuadra en cada hora con el calendario de Ceuta y Melilla y los valores BOE', () => {
    const dias = Object.entries(HISTORICO).filter(([f, d]) => f >= '2026-01-01' && f <= '2026-12-31' && d.pcm);
    expect(dias.length).toBeGreaterThan(200);
    let n = 0;
    for (const [f, d] of dias) for (const x of diaConImpuestos(f, d, 4.6, 'melilla')) { expect(Math.abs(x.regulado - reguladoEnergia(REGULADOS[2026])[x.periodo])).toBeLessThan(0.00002); n++; }
    expect(n).toBeGreaterThan(4000);
  });
  it('15/10/2026, 10-11 h: punta en la Península (252,03 €/MWh), llano en Ceuta y Melilla (182,57 €/MWh)', () => {
    const d = HISTORICO['2026-10-15'];
    expect(d.p[10]).toBeCloseTo(252.03, 2);
    expect(d.pcm?.[10]).toBeCloseTo(182.57, 2);
    expect(diaConImpuestos('2026-10-15', d, 4.6, 'ceuta')[10].periodo).toBe('P2');
  });
});

describe('series del día', () => {
  const d = { p: [100, 50, 200, 80], t: [0, 0, 0, 0] };
  it('resumen y mejor bloque', () => {
    const horas = diaConImpuestos('2026-10-15', d);
    const r = resumen(horas);
    expect(r.min.h).toBe(1);
    expect(r.max.h).toBe(2);
    expect(mejorBloque(horas, 2).inicio).toBe(0); // (100+50)/2 < (50+200)/2 < (200+80)/2
  });
  it('precios iguales: gana el primer bloque del día; un bloque nunca pasa de medianoche', () => {
    const iguales = diaConImpuestos('2026-10-15', { p: [80, 80, 80, 80, 80], t: [0, 0, 0, 0, 0] });
    expect(mejorBloque(iguales, 2).inicio).toBe(0);
    const tarde = diaConImpuestos('2026-10-15', { p: [200, 200, 200, 50], t: [0, 0, 0, 0] });
    const b = mejorBloque(tarde, 2); // la última hora es la más barata, pero el bloque de 2 h debe caber en el día
    expect(b.inicio + 2).toBeLessThanOrEqual(tarde.length);
    expect(b.inicio).toBe(2);
  });
  it('coste de un tramo: 2 kWh en 2 h desde las 0:30 sobre 0,1 / 0,2 / 0,3 €/kWh → 0,40 €', () => {
    expect(costeTramo([0.1, 0.2, 0.3], 0.5, 2, 2)).toBeCloseTo(0.4, 10);
  });
  it('mejor hora de inicio con paso de 15 minutos', () => {
    const m = mejorInicio([0.3, 0.1, 0.1, 0.3], 2, 2);
    expect(m.inicio).toBe(1);
    expect(m.coste).toBeCloseTo(0.2, 10);
    expect(m.peor).toBeCloseTo(0.4, 10); // 0:00 o 2:00 → 0,3 + 0,1
  });
  it('precio medio estimado: media hora a hora de los días del mismo tipo', () => {
    const h = { '2026-10-13': { p: Array(24).fill(100), t: Array(24).fill(1) }, '2026-10-14': { p: Array(24).fill(200), t: Array(24).fill(1) },
      '2026-10-08': { p: Array(24).fill(300), t: Array(24).fill(1) }, '2026-10-09': { p: Array(24).fill(400), t: Array(24).fill(1) },
      '2026-10-11': { p: Array(24).fill(999), t: Array(24).fill(1) } };
    const e = perfilEstimado('2026-10-15', h);
    expect(e.p[5]).toBeCloseTo(250, 10); // el domingo 11 no cuenta para un jueves
    expect(diaOEstimado('2026-10-15', h).estimado).toBe(true);
    expect(diaOEstimado('2026-10-14', h).estimado).toBe(false);
  });
});

describe('recorrido del testeador (19/12/2026): tramos reales, días de 23 y 25 horas, precios publicados', () => {
  it('2 kW durante 90 minutos desde las 0:30 = suma de los intervalos reales (1 kWh a 0,10 + 2 kWh a 0,20 → 0,50 €)', () => {
    expect(costeTramo([0.1, 0.2, 0.3], 0.5, 1.5, 2 * 1.5)).toBeCloseTo(0.5 * 2 * 0.1 + 1 * 2 * 0.2, 10);
  });
  it('2 kW durante 2 horas: 4 kWh repartidos al precio de cada hora', () => {
    expect(costeTramo([0.1, 0.3], 0, 2, 4)).toBeCloseTo(2 * 0.1 + 2 * 0.3, 10);
  });
  it('día de 25 horas: la hora 2 aparece dos veces en la tabla y la serie por hora de reloj tiene 24 valores', () => {
    const h = [0, 1, 2, 2, ...Array.from({ length: 21 }, (_, i) => i + 3)];
    const horas = diaConImpuestos('2026-10-25', { p: h.map((_, i) => 100 + i), t: h.map(() => 0), h });
    expect(horas).toHaveLength(25);
    expect(horas.filter((x) => x.h === 2)).toHaveLength(2);
    const r = porReloj(horas);
    expect(r).toHaveLength(24);
    expect(r[2]).toBe(horas[2].ttc); // primera hora 2
    expect(r[3]).toBe(horas[4].ttc); // la hora 3 es la quinta fila
    expect(r[23]).toBe(horas[24].ttc);
  });
  it('día de 23 horas: no hay hora 2; la serie por hora de reloj no desplaza las demás', () => {
    const h = [0, 1, ...Array.from({ length: 21 }, (_, i) => i + 3)];
    const horas = diaConImpuestos('2027-03-28', { p: h.map((_, i) => 100 + i), t: h.map(() => 0), h });
    expect(horas).toHaveLength(23);
    const r = porReloj(horas);
    expect(r).toHaveLength(24);
    expect(r[3]).toBe(horas[2].ttc);
    expect(r[2]).toBe(horas[2].ttc); // hora inexistente: precio de la siguiente, nunca 0
    expect(r[23]).toBe(horas[22].ttc);
    expect(r.every((x) => x > 0)).toBe(true);
  });
  it('un día de 23 o 25 horas no entra en el precio medio estimado; un día sin dato es una estimación, nunca un precio 0', () => {
    const d24 = { p: Array(24).fill(100), t: Array(24).fill(1) };
    const hist = { '2026-10-19': d24, '2026-10-20': d24, '2026-10-21': d24, '2026-10-22': d24, '2026-10-23': { p: Array(25).fill(900), t: Array(25).fill(1) } };
    const e = diaOEstimado('2026-10-26', hist);
    expect(e.estimado).toBe(true);
    expect(e.dia.p).toHaveLength(24);
    expect(e.dia.p.every((x) => x === 100)).toBe(true);
  });
  it('etiqueta de la última hora: 23:00–24:00', () => { expect(tramo(23)).toBe('23:00–24:00'); });
  it('a las 22 h con dos horas publicadas y tres pedidas: ningún tramo completo con precios publicados', () => {
    const precios = [...Array(24).fill(0.2), ...Array(24).fill(0.1)]; // mañana (estimado) más barato
    expect(buscarInicio(precios, 3, 3, 22, 23.75, 24)).toBeNull();
    const todos = buscarInicio(precios, 3, 3, 22, 23.75)!;
    expect(todos.b.inicio).toBe(23.75); // el mejor tramo pisa mañana…
    expect(horasEstimadas(todos.b.inicio, 3, 24)).toBe(3); // …y 3 de sus horas de reloj (0, 1 y 2) son estimadas
    expect(horasEstimadas(22, 3, 24)).toBe(1); // 22-23 y 23-24 publicadas, 0-1 estimada
    expect(horasEstimadas(22, 2, 24)).toBe(0);
    expect(horasEstimadas(5, 2, 0)).toBe(2); // hoy sin publicar: todo estimado
  });
  it('cuando se publica mañana, el mismo cálculo encuentra el tramo (nada se conserva del resultado anterior)', () => {
    const precios = [...Array(24).fill(0.2), ...Array(24).fill(0.1)];
    const r = buscarInicio(precios, 3, 3, 22, 23.75, 48)!;
    expect(r.b.inicio).toBe(23.75);
    expect(horasEstimadas(r.b.inicio, 3, 48)).toBe(0);
  });
  it('dos horas publicadas y dos pedidas a las 22 h: el único tramo publicado es el de las 22:00', () => {
    const r = buscarInicio([...Array(24).fill(0.2), ...Array(24).fill(0.1)], 2, 4, 22, 23.75, 24)!;
    expect(r.b.inicio).toBe(22);
    expect(r.b.coste).toBeCloseTo(0.8, 10);
  });
});

describe('factura PVPC 2.0TD', () => {
  it('financiación del bono social: 6,979247 €/año hasta el 25/06/2026, 9,011295 € desde el 26/06/2026', () => {
    expect(financiacionBonoAnual('2026-06-25')).toBe(6.979247);
    expect(financiacionBonoAnual('2026-06-26')).toBe(9.011295);
    const junio = factura({ dias: 30, kwP1: 4.6, kwP2: 4.6, kwh: 270, energia: 30, fecha: '2026-06-20' });
    expect(junio.financiacionBono).toBeCloseTo(0.5736, 4); // 6,979247 × 30 / 365
  });
  it('potencia regulada 2026: P1 = 23,324952 + 4,379461 + 3,113 €/kW·año; P2 = 0,443770 + 0,281653', () => {
    expect(potenciaRegulada(REGULADOS[2026]).P1).toBeCloseTo(30.817413, 6);
    expect(potenciaRegulada(REGULADOS[2026]).P2).toBeCloseTo(0.725423, 6);
  });
  it('2027 (BOE del 29/12/2026): P1 = 23,054645 + 4,194775 + 3,113; P2 = 0,431288 + 0,269775; energía punta 0,030961 + 0,061581', () => {
    expect(potenciaRegulada(REGULADOS[2027]).P1).toBeCloseTo(30.36242, 6);
    expect(potenciaRegulada(REGULADOS[2027]).P2).toBeCloseTo(0.701063, 6);
    expect(reguladoEnergia(REGULADOS[2027]).P1).toBeCloseTo(0.092542, 6);
  });
  it('los precios de Red Eléctrica de 2027, cuando los haya, llevan los peajes y cargos de 2027', () => {
    for (const [f, d] of Object.entries(HISTORICO).filter(([f]) => f >= '2027-01-01' && f <= '2027-12-31'))
      for (const x of diaConImpuestos(f, d)) expect(Math.abs(x.regulado - reguladoEnergia(REGULADOS[2027])[x.periodo])).toBeLessThan(0.00002);
  });
  it('factura a caballo de los dos años: 30 días hasta el 10/01/2027 = 20 días de 2026 + 10 de 2027', () => {
    expect(potenciaPeriodo(4.6, 4.6, 30, '2027-01-10')).toBeCloseTo((4.6 * 31.542836 * 20 + 4.6 * 31.063483 * 10) / 365, 6);
    expect(potenciaPeriodo(4.6, 4.6, 30, '2026-12-31')).toBeCloseTo(4.6 * 31.542836 * 30 / 365, 6);
    expect(potenciaPeriodo(4.6, 4.6, 30, '2027-02-15')).toBeCloseTo(4.6 * 31.063483 * 30 / 365, 6);
  });
  it('el año por defecto cambia el 1 de enero de 2027 a medianoche en Madrid', async () => {
    vi.useFakeTimers();
    try {
      for (const [ahora, anio, p1] of [['2026-12-31T22:59:00Z', 2026, 23.324952], ['2026-12-31T23:01:00Z', 2027, 23.054645]] as const) {
        vi.setSystemTime(new Date(ahora)); vi.resetModules();
        const m = await import('./params');
        expect([m.P.year, m.P.peajes.potencia_eur_kw_ano.P1]).toEqual([anio, p1]);
      }
    } finally { vi.useRealTimers(); vi.resetModules(); }
  });
  it('30 días, 4,6 kW, 270 kWh y 30 € de energía en octubre de 2026 → 55,23 € (financiación del bono 9,011295 €/año, Orden TED/634/2026)', () => {
    const f = factura({ dias: 30, kwP1: 4.6, kwP2: 4.6, kwh: 270, energia: 30, fecha: '2026-10-15' });
    expect(f.potencia).toBeCloseTo(11.9258, 4);
    expect(f.financiacionBono).toBeCloseTo(0.7407, 4);
    expect(f.iee).toBeCloseTo(2.1814, 4);
    expect(f.contador).toBeCloseTo(0.7989, 4);
    expect(f.total).toBeCloseTo(55.23, 2);
  });
  it('mismo caso en Ceuta: IPSI del 1 % sobre el importe total facturado → 46,10 €', () => {
    const f = factura({ dias: 30, kwP1: 4.6, kwP2: 4.6, kwh: 270, energia: 30, fecha: '2026-10-15', region: 'ceuta' });
    expect(f.imp.indirecto).toBe('IPSI');
    expect(f.baseIndirecto).toBeCloseTo(45.6467, 4);
    expect(f.indirecto).toBeCloseTo(0.4565, 4);
    expect(f.total).toBeCloseTo(46.1, 2);
  });
  it('mismo caso con bono social vulnerable (42,5 %) y límite de 2222 kWh/año → 37,82 €', () => {
    const f = factura({ dias: 30, kwP1: 4.6, kwP2: 4.6, kwh: 270, energia: 30, fecha: '2026-10-15', bono: 0.425, limiteAnualKwh: 2222 });
    expect(f.kwhConDescuento).toBeCloseTo(182.63, 2);
    expect(f.descuentoBono).toBeCloseTo(13.6927, 4);
    expect(f.total).toBeCloseTo(37.82, 2);
  });
});

describe('etiqueta energética de la UE', () => {
  it('lavadora 8 kg: SCE 0,909 kWh; clase C (índice ≤ 69) → 0,627 kWh por ciclo', () => {
    expect(sceLavadora(8)).toBeCloseTo(0.909, 3);
    expect(kwhLavadora(8, 'C')).toBeCloseTo(0.627, 3);
  });
  it('lavavajillas 13 servicios: SPEC 1,675 kWh; clase D (índice < 50) → 0,838 kWh', () => {
    expect(specLavavajillas(13)).toBeCloseTo(1.675, 3);
    expect(kwhLavavajillas(13, 'D')).toBeCloseTo(0.838, 3);
  });
  it('horno 65 litros: SEC 0,82 kWh; clase A (índice < 107) → 0,877 kWh', () => {
    expect(secHorno(65)).toBeCloseTo(0.82, 2);
    expect(kwhHorno(65, 'A')).toBeCloseTo(0.877, 3);
  });
  it('coche: 60 kWh del 20 al 80 % a 2,3 kW → 36 kWh en 15,65 h', () => {
    const r = recarga(60, 20, 80, 2.3);
    expect(r.kwh).toBeCloseTo(36, 10);
    expect(r.horas).toBeCloseTo(15.652, 3);
  });
});

describe('bono social (RD 897/2017)', () => {
  it('umbral: 2 adultos y 1 menor → 8400 × (1,5 + 0,3 + 0,5) = 19 320 €', () => {
    expect(umbralRenta(2, 1, false)).toBeCloseTo(19320, 6);
  });
  it('categoría por renta: 9000 € → severo (≤ 9660 €); 15 000 € → vulnerable; 20 000 € → no', () => {
    const base = { adultos: 2, menores: 1, especial: false, via: 'renta' as const };
    expect(categoria({ ...base, renta: 9000 }).cat).toBe('severo');
    expect(categoria({ ...base, renta: 15000 }).cat).toBe('vulnerable');
    expect(categoria({ ...base, renta: 20000 }).cat).toBe('no');
  });
  it('familia numerosa: vulnerable sea cual sea la renta, severa hasta 2 IPREM (16 800 €)', () => {
    const fam = { adultos: 2, menores: 3, especial: false, via: 'numerosa' as const };
    expect(categoria({ ...fam, renta: 40000 }).cat).toBe('vulnerable');
    expect(categoria({ ...fam, renta: 16000 }).cat).toBe('severo');
  });
  it('límites de consumo con descuento (art. 6.2)', () => {
    expect(limiteKwh(1, 0, 'renta')).toBe(1587);
    expect(limiteKwh(3, 1, 'renta')).toBe(2222);
    expect(limiteKwh(4, 0, 'renta')).toBe(2698);
    expect(limiteKwh(4, 2, 'numerosa')).toBe(4761);
  });
  it('descuentos vigentes 2026 del RDL 7/2026', () => {
    expect([P.bono_social.descuento_vulnerable, P.bono_social.descuento_severo]).toEqual([0.425, 0.575]);
  });
  it('el descuento sigue la fecha: 42,5/57,5 % hasta el 31/1/2027 (RDL 49/2026, art. 17), 35/50 % desde el 1/2/2027 sin nueva prórroga', () => {
    expect([descuento('vulnerable', '2026-12-31'), descuento('severo', '2026-12-31')]).toEqual([0.425, 0.575]);
    expect([descuento('vulnerable', '2027-01-15'), descuento('severo', '2027-01-15')]).toEqual([0.425, 0.575]);
    expect([descuento('vulnerable', '2027-01-31'), descuento('severo', '2027-01-31')]).toEqual([0.425, 0.575]);
    expect([descuento('vulnerable', '2027-02-01'), descuento('severo', '2027-02-05'), descuento('no', '2027-02-05')]).toEqual([0.35, 0.5, 0]);
  });
});
