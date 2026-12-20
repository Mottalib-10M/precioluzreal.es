/**
 * Precio de la luz PVPC de hoy o de mañana, hora a hora, con impuestos (herramienta principal).
 * Modos: 'hoy' (accueil), 'manana', 'baratas' (las N horas más baratas y el mejor bloque seguido).
 */
import SelectField from '../ui/SelectField';
import Toggle from '../ui/Toggle';
import NumberField from '../ui/NumberField';
import Grafico, { tercio, COLORES } from './Grafico';
import { Frame, ResultPanel, T, kwh, useParams, type L } from './kit';
import { useDia } from './useDia';
import { resumen, masBaratas, mejorBloque, tramo, impuestosDelDia, regionDe, esCeutaMelilla, type Region } from '../../lib/engine/pvpc';
import { opcionesRegion } from './regiones';
import { displayDate, formatNumber } from '../../lib/format';
import type { Bundle } from '../../lib/bundle';

interface Props { lang: L; mode?: 'hoy' | 'manana' | 'baratas'; datos: Bundle; methodHref?: string }

export default function PrecioCalc({ lang, mode = 'hoy', datos, methodHref }: Props) {
  const [v, set] = useParams({ d: mode === 'manana' ? 1 : 0, r: 0, n: 3, imp: 1 });
  const region: Region = regionDe(v.r);
  const dia = useDia(datos, v.d === 1 ? 1 : 0, 4.6, region);
  const conImp = v.imp !== 0;
  const val = (x: { ttc: number; sin: number }) => (conImp ? x.ttc : x.sin);
  const r = resumen(dia.horas);
  const n = Math.max(1, Math.min(8, Math.round(v.n)));
  const bloque = mejorBloque(dia.horas, n);
  const baratas = masBaratas(dia.horas, n);
  const imp = impuestosDelDia(dia.fecha, 4.6, region);
  const tag = lang === 'es' ? 'es-ES' : 'en-GB';
  const fechaTxt = displayDate(dia.fecha, tag);
  const ahora = dia.actual >= 0 ? dia.horas[dia.actual] : null;
  const mediaSel = conImp ? r.media : r.mediaSin;
  // Día sin dato oficial: ningún texto debe presentar los valores como los de Red Eléctrica.
  const est = dia.estimado;
  const canarias = region === 'canarias';
  // Lo que aún se puede aprovechar hoy: mejor bloque entre las horas que quedan (la hora en curso incluida).
  const quedan = dia.actual > 0 ? dia.horas.slice(dia.actual) : [];
  const resto = quedan.length >= n ? mejorBloque(quedan, n) : null;
  const sinDe = (h: typeof dia.horas) => h.reduce((s, x) => s + x.sin, 0) / h.length;
  const pasada = (i: number) => (dia.actual > i ? T(lang, ', ya pasada', ', already past') : '');
  // Una sola hora: « 1 hora », nunca « 1 horas ».
  const hN = T(lang, n === 1 ? '1 hora' : `${n} horas`, n === 1 ? '1 hour' : `${n} hours`);
  // Un bloque se da con su hora de inicio Y de fin (09:00–11:00), no solo el inicio.
  const ini = (h: typeof dia.horas, k: number) => `${tramo(h[k].h).slice(0, 5)}–${tramo(h[k + n - 1].h).slice(6)}`;
  // Zona horaria de las horas mostradas. En Canarias no se indica: ninguna fuente oficial leída dice si son locales o peninsulares.
  const zona = canarias ? '' : T(lang, 'hora peninsular', 'mainland Spain time');
  const head = mode === 'baratas'
    ? T(lang, `${n === 1 ? 'La hora más barata' : `Las ${n} horas seguidas más baratas`}${est ? ' (estimación)' : ''}, ${fechaTxt}`, `${n === 1 ? 'Cheapest hour' : `Cheapest ${n} hours in a row`}${est ? ' (estimate)' : ''}, ${fechaTxt}`)
    : T(lang, `Precio medio PVPC${est ? ' estimado' : ''}, ${fechaTxt}`, `${est ? 'Estimated average' : 'Average'} PVPC price, ${fechaTxt}`);
  const value = mode === 'baratas' ? `${tramo(dia.horas[bloque.inicio].h).slice(0, 5)}–${tramo(dia.horas[bloque.inicio + n - 1].h).slice(6)}` : kwh(mediaSel, lang);
  const impTxt = imp.indirecto === 'IGIC'
    ? T(lang, `impuesto eléctrico ${formatNumber(imp.iee * 100, 2, lang)} % e IGIC 0 %`, `electricity tax ${formatNumber(imp.iee * 100, 2, lang)}% and 0% IGIC`)
    : imp.indirecto === 'IPSI'
    ? T(lang, `impuesto eléctrico ${formatNumber(imp.iee * 100, 2, lang)} % e IPSI ${formatNumber(imp.iva * 100, 0, lang)} %`, `electricity tax ${formatNumber(imp.iee * 100, 2, lang)}% and ${formatNumber(imp.iva * 100, 0, lang)}% IPSI`)
    : T(lang, `impuesto eléctrico ${formatNumber(imp.iee * 100, 2, lang)} % e IVA ${formatNumber(imp.iva * 100, 0, lang)} %`, `electricity tax ${formatNumber(imp.iee * 100, 2, lang)}% and ${formatNumber(imp.iva * 100, 0, lang)}% VAT`);
  const rows = [
    ...(mode === 'baratas' ? [{ label: T(lang, n === 1 ? 'Precio de esa hora' : `Media de esas ${n} horas`, n === 1 ? 'Price of that hour' : `Average of those ${n} hours`), value: kwh(conImp ? bloque.media : dia.horas.slice(bloque.inicio, bloque.inicio + n).reduce((s, x) => s + x.sin, 0) / n, lang), strong: true }] : []),
    ...(ahora ? [{ label: T(lang, `Ahora (${tramo(ahora.h)})`, `Now (${tramo(ahora.h)})`), value: kwh(val(ahora), lang), strong: mode !== 'baratas' }] : []),
    { label: T(lang, `Hora más barata (${tramo(r.min.h)}${pasada(r.min.i)})`, `Cheapest hour (${tramo(r.min.h)}${pasada(r.min.i)})`), value: kwh(val(r.min), lang) },
    { label: T(lang, `Hora más cara (${tramo(r.max.h)})`, `Most expensive hour (${tramo(r.max.h)})`), value: kwh(val(r.max), lang) },
    ...(mode !== 'baratas' ? [{ label: T(lang, `Mejor bloque de ${hN}${est ? ' (estimación)' : ''}${pasada(bloque.inicio)}`, `Best ${n}-hour block${est ? ' (estimate)' : ''}${pasada(bloque.inicio)}`), value: `${ini(dia.horas, bloque.inicio)} · ${kwh(conImp ? bloque.media : dia.horas.slice(bloque.inicio, bloque.inicio + n).reduce((s, x) => s + x.sin, 0) / n, lang)}` }] : []),
    ...(resto && quedan[resto.inicio].i !== bloque.inicio ? [{ label: T(lang, `Mejor bloque de ${hN} que queda hoy`, `Best ${n}-hour block left today`), value: `${ini(quedan, resto.inicio)} · ${kwh(conImp ? resto.media : sinDe(quedan.slice(resto.inicio, resto.inicio + n)), lang)}` }] : []),
    { label: conImp ? T(lang, 'Media sin impuestos', 'Average before taxes') : T(lang, 'Media con impuestos', 'Average with taxes'), value: kwh(conImp ? r.mediaSin : r.media, lang), note: true },
    ...(zona ? [{ label: T(lang, 'Horas indicadas', 'Times shown'), value: zona, note: true }] : []),
  ];
  const aviso = dia.estimado ? (
    <p className="mt-3 rounded-md border-l-4 border-amber-600 bg-amber-50 px-3 py-2 text-sm text-amber-900" role="note">
      {v.d === 1
        ? T(lang, `El precio de mañana aún no figura en nuestros datos (Red Eléctrica suele publicarlo hacia las 20:15 y la página se actualiza después). Mientras tanto: precio medio estimado, no el precio exacto del día (media hora a hora de los ${dia.diasUsados} últimos días del mismo tipo).`, `Tomorrow’s price is not in our data yet (Red Eléctrica usually publishes it around 8:15 pm and this page updates afterwards). Meanwhile: estimated average price, not the exact price for the day (hour-by-hour average of the last ${dia.diasUsados} days of the same type).`)
        : T(lang, `Precio medio estimado, no el precio exacto del día: el dato oficial de este día no estaba disponible al generar la página (media hora a hora de los ${dia.diasUsados} últimos días del mismo tipo).`, `Estimated average price, not the exact price for the day: the official figure was not available when this page was built (hour-by-hour average of the last ${dia.diasUsados} days of the same type).`)}
      {/* Mañana sin publicar: cuándo se actualizaron los datos por última vez, junto al aviso (no al pie de la tabla). */}
      {v.d === 1 && <span className="mt-1 block">{T(lang, `Última actualización de los datos: ${displayDate(datos.generadoFecha, tag)} a las ${datos.generadoHora} (hora de Madrid).`, `Data last updated: ${displayDate(datos.generadoFecha, tag)} at ${datos.generadoHora} (Madrid time).`)}</span>}
    </p>
  ) : null;
  return (
    <Frame
      form={<>
        <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
          <Toggle id="pc-dia" label={T(lang, 'Día', 'Day')} value={String(v.d)} onChange={(x) => set('d')(Number(x))} options={[{ value: '0', label: T(lang, 'Hoy', 'Today') }, { value: '1', label: T(lang, 'Mañana', 'Tomorrow') }]} />
          <Toggle id="pc-imp" label={T(lang, 'Impuestos', 'Taxes')} value={String(v.imp)} onChange={(x) => set('imp')(Number(x))} options={[{ value: '1', label: T(lang, 'Incluidos', 'Included') }, { value: '0', label: T(lang, 'Excluidos', 'Excluded') }]} />
        </div>
        <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
          <SelectField id="pc-region" label={T(lang, 'Dónde vives', 'Where you live')} value={String(v.r)} onChange={(x) => set('r')(Number(x))} options={opcionesRegion(lang)} help={esCeutaMelilla(region) ? T(lang, 'Precio propio de Ceuta y Melilla (columna CYM de Red Eléctrica): la punta va de 11 a 15 h y de 19 a 23 h.', 'Ceuta and Melilla’s own price (Red Eléctrica CYM column): peak runs 11 am–3 pm and 7–11 pm.') : undefined} />
          <NumberField id="pc-n" label={T(lang, 'Horas que necesitas', 'Hours you need')} value={n} onChange={set('n')} unit="h" min={1} max={8} lang={lang} help={T(lang, 'De 1 a 8 horas seguidas', 'From 1 to 8 hours in a row')} />
        </div>
        {mode === 'baratas' && (
          <div>
            <p className="text-sm font-medium text-navy-800">{T(lang, n === 1 ? 'La hora más barata' : `Las ${n} horas más baratas (no seguidas)`, n === 1 ? 'The cheapest hour' : `The ${n} cheapest hours (not necessarily in a row)`)}</p>
            <ul className="mt-1 flex flex-wrap gap-2">{baratas.sort((a, b) => a.i - b.i).map((x) => <li key={x.i} className="tabular-nums rounded-md border border-navy-200 px-2 py-1 text-sm text-navy-800">{tramo(x.h)} · {kwh(val(x), lang)}</li>)}</ul>
          </div>
        )}
      </>}
      result={<ResultPanel lang={lang} head={head} value={value} rows={rows} methodHref={methodHref} badge={aviso}
        hyp={T(lang, 'Término de energía del PVPC (columna PCB del archivo de Red Eléctrica, o CYM en Ceuta y Melilla) multiplicado por (1 + impuesto eléctrico) y por (1 + IVA, IGIC o IPSI) vigentes ese día. Hora de Madrid.', 'PVPC energy term (PCB column of the Red Eléctrica file, or CYM in Ceuta and Melilla) multiplied by (1 + electricity tax) and by (1 + VAT, IGIC or IPSI) in force that day. Madrid time.')}
        copyText={`${head}: ${value}${zona ? ` (${zona})` : ''}`} estado={est ? 'estimado' : 'oficial'} params={v} />}
      after={<>
        {/* Texto explicativo después del resultado: en el móvil, fecha, precio de ahora y estado van antes (2026-12-20). */}
        <p className="mb-4 text-sm text-navy-700" data-explica>{T(lang, `${est ? 'Estimación propia del precio PVPC 2.0TD (aún no es el dato de Red Eléctrica)' : 'Precio PVPC 2.0TD de Red Eléctrica'} para ${fechaTxt}, ${conImp ? `con ${impTxt}` : 'sin impuestos'}. Incluye energía, peajes y cargos; la potencia y el contador se pagan aparte (ver la factura).`, `${est ? 'Our own estimate of the PVPC 2.0TD price (not yet the Red Eléctrica figure)' : 'Red Eléctrica PVPC 2.0TD price'} for ${fechaTxt}, ${conImp ? `with ${impTxt}` : 'before taxes'}. Includes energy, tolls and charges; power and meter are billed separately (see the bill).`)}</p>
        <Grafico horas={dia.horas} lang={lang} actual={dia.actual} marca={mode === 'baratas' ? { inicio: bloque.inicio, n } : undefined} conImp={conImp} estimado={est} aria={T(lang, `Precio de la luz hora a hora, ${fechaTxt}`, `Hourly electricity price, ${fechaTxt}`)} />
        <div className="mt-4 overflow-x-auto">
          <table className="journal w-full text-sm">
            <caption className="mb-2 text-left text-sm text-navy-700">{T(lang, `${est ? 'Estimación de las' : 'Las'} ${dia.horas.length} horas del ${fechaTxt}${canarias ? '' : ' (hora peninsular)'}`, `${est ? 'Estimate for all' : 'All'} ${dia.horas.length} hours of ${fechaTxt}${canarias ? '' : ' (mainland time)'}`)}</caption>
            <thead><tr><th scope="col" className="px-2 py-2 text-left">{T(lang, 'Hora', 'Hour')}</th><th scope="col" className="px-2 py-2 text-left">{T(lang, 'Periodo', 'Period')}</th><th scope="col" className="px-2 py-2 text-right">{T(lang, 'Sin impuestos', 'Before taxes')}</th><th scope="col" className="px-2 py-2 text-right">{T(lang, 'Con impuestos', 'With taxes')}</th><th scope="col" className="px-2 py-2 text-left">{T(lang, 'Nivel', 'Level')}</th></tr></thead>
            <tbody>{dia.horas.map((x, k) => {
              const t3 = tercio(dia.horas, x);
              return (
                <tr key={k} className={`border-b border-navy-100 ${k === dia.actual ? 'bg-accent-50 font-semibold' : ''}`}>
                  <td className="tabular-nums px-2 py-1.5">{tramo(x.h)}{k > 0 && dia.horas[k - 1].h === x.h ? T(lang, ' (hora repetida, cambio de hora)', ' (repeated hour, clock change)') : ''}{k === dia.actual ? T(lang, ' · ahora', ' · now') : ''}</td>
                  <td className="px-2 py-1.5">{x.periodo === 'P1' ? T(lang, 'Punta', 'Peak') : x.periodo === 'P2' ? T(lang, 'Llano', 'Standard') : T(lang, 'Valle', 'Off-peak')}</td>
                  <td className="tabular-nums px-2 py-1.5 text-right">{formatNumber(x.sin, 4, lang)}</td>
                  <td className="tabular-nums px-2 py-1.5 text-right">{formatNumber(x.ttc, 4, lang)}</td>
                  <td className="px-2 py-1.5"><span className="inline-flex items-center gap-1.5"><span className="inline-block h-2 w-2 rounded-full" style={{ background: COLORES[t3] }} aria-hidden="true" />{t3 === 'barata' ? T(lang, 'barata', 'cheap') : t3 === 'media' ? T(lang, 'media', 'mid') : T(lang, 'cara', 'expensive')}</span></td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-navy-600">{T(lang, `${est ? `Estimación propia, no es el dato oficial de este día: media hora a hora de los ${dia.diasUsados} últimos días del mismo tipo publicados por Red Eléctrica (e·sios)` : 'Fuente: Red Eléctrica (e·sios)'}, término de facturación de energía activa del PVPC 2.0TD, en €/kWh. Datos descargados el ${displayDate(datos.generadoFecha, tag)} a las ${datos.generadoHora} (hora de Madrid).`, `${est ? `Our own estimate, not the official figure for this day: hour-by-hour average of the last ${dia.diasUsados} days of the same type published by Red Eléctrica (e·sios)` : 'Source: Red Eléctrica (e·sios)'}, PVPC 2.0TD active energy billing term, in €/kWh. Data downloaded on ${displayDate(datos.generadoFecha, tag)} at ${datos.generadoHora} (Madrid time).`)}</p>
      </>}
    />
  );
}
