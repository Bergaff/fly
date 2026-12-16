import { useEffect, useState } from "react";

type Recording = { schema: string; sha256: string; source: string; paper: string; sampleRateHz: number; flyIds: number[]; nRoi: number; stimulusCodes: number[]; mean: number[]; flyTraces: number[][] };
const expectedHash = "efd147e0eb9fe76ed0a582f724540925b5448d8281a9ca934c601f53389be5a3";
function validate(value: unknown): Recording {
  const d = value as Recording;
  if (!d || d.schema !== "ketkar-l1-staircase-v1" || d.sha256 !== expectedHash || d.sampleRateHz !== 10 || d.nRoi !== 66 || !Array.isArray(d.flyIds) || d.flyIds.length !== 9 || !Array.isArray(d.mean) || d.mean.length !== 901 || !Array.isArray(d.stimulusCodes) || d.stimulusCodes.length !== 901 || !Array.isArray(d.flyTraces) || d.flyTraces.length !== 9 || d.flyTraces.some(t => !Array.isArray(t) || t.length !== 901 || t.some(x => !Number.isFinite(x))) || d.mean.some(x => !Number.isFinite(x)) || d.stimulusCodes.some(x => !Number.isInteger(x) || x < 0 || x > 8)) throw new Error("Неверный формат файла данных");
  return d;
}
const levels = [0, .25, .5, .75, 1, .75, .5, .25, 0];
export default function VisualRecording() {
  const [data, setData] = useState<Recording | null>(null);
  const [error, setError] = useState("");
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [fly, setFly] = useState("mean");
  useEffect(() => { let active = true; fetch(`${import.meta.env.BASE_URL}local-sensory/ketkar-l1.json`).then(r => { if (!r.ok) throw Error(); return r.json(); }).then(d => { if (active) setData(validate(d)); }).catch(() => {}); return () => { active = false; }; }, []);
  useEffect(() => { if (!playing) return; const timer = window.setInterval(() => setIndex(i => { if (i >= 900) { setPlaying(false); return 900; } return i + 1; }), 100); return () => clearInterval(timer); }, [playing]);
  const load = async (file?: File) => { if (!file) return; try { if (file.size > 1_000_000) throw Error("Файл слишком большой"); setData(validate(JSON.parse(await file.text()))); setIndex(0); setPlaying(false); setError(""); } catch { setError("Не удалось открыть данные: выберите преобразованный JSON Ketkar L1."); } };
  const trace = data ? fly === "mean" ? data.mean : data.flyTraces[Number(fly)] : [];
  const low = data ? Math.min(-.3, ...trace) : -.3, high = data ? Math.max(.5, ...trace) : .5;
  const path = trace.map((v, i) => `${i ? "L" : "M"}${(i / 900 * 700).toFixed(1)},${(185 - (v-low)/(high-low)*150).toFixed(2)}`).join(" ");
  const intensity = data ? levels[data.stimulusCodes[index]] : 0;
  return <section className="border p-5" aria-label="Запись зрительного эксперимента L1">
    <div className="font-mono text-[10px] text-muted-foreground">ЭКСПЕРИМЕНТАЛЬНЫЙ КАЛЬЦИЕВЫЙ СИГНАЛ · НЕ ПРОГНОЗ</div><h3 className="mt-2 text-xl font-semibold">Световая лестница и ответ L1</h3>
    <p className="mt-2 text-sm leading-6 text-muted-foreground">Визуальное воспроизведение ступеней яркости и измеренный сигнал зрительных нейронов дрозофилы. Стимул — условная реконструкция яркости, не исходное видео. ΔF/F₀ — кальциевый сигнал, не поведение.</p>
    {!data ? <div className="mt-4"><p className="text-sm">Локальные данные не найдены. Откройте подготовленный JSON из полученного файла.</p><label className="mt-3 block text-xs">Загрузить преобразованные данные <input className="mt-2 block" type="file" accept="application/json,.json" onChange={e => void load(e.target.files?.[0])} /></label>{error && <p role="alert" className="text-sm">{error}</p>}</div> : <>
    <div className="mt-5 grid gap-4 md:grid-cols-[220px_1fr]"><div><div className="flex h-36 items-center justify-center border text-center text-xs" style={{backgroundColor:`rgb(${Math.round(intensity*255)} ${Math.round(intensity*255)} ${Math.round(intensity*255)})`,color:intensity>.5?'black':'white'}}>Реконструкция света<br />{Math.round(intensity*100)}% от максимума</div><p className="mt-2 text-xs text-muted-foreground">{(index / 10).toFixed(1)} / 90.0 с · {fly === "mean" ? "Среднее по 9 мухам" : `Муха ${data.flyIds[Number(fly)]}`}<br />Ответ: {trace[index].toFixed(3)} ΔF/F₀</p></div><div><label className="text-xs">Показать <select value={fly} onChange={e=>setFly(e.target.value)} className="ml-2 border bg-background p-2"><option value="mean">Среднее по мухам</option>{data.flyIds.map((id, i)=><option key={id} value={i}>Муха {id}</option>)}</select></label><svg className="mt-2 h-48 w-full border" viewBox="0 0 700 200" preserveAspectRatio="none" role="img" aria-label={`График кальциевого ответа: от ${low.toFixed(2)} до ${high.toFixed(2)} ΔF/F₀ за 90 секунд`}><line x1="0" x2="700" y1={185-(0-low)/(high-low)*150} y2={185-(0-low)/(high-low)*150} stroke="currentColor" strokeOpacity=".3"/><path d={path} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke"/><line x1={index/900*700} x2={index/900*700} y1="0" y2="200" stroke="#e87820" strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg><div className="flex justify-between text-[10px] text-muted-foreground"><span>0 с · шкала ΔF/F₀: {low.toFixed(2)}…{high.toFixed(2)}</span><span>90 с</span></div></div></div>
    <div className="mt-4 flex items-center gap-3"><button className="border px-3 py-2 text-xs" type="button" onClick={()=>{ if(index>=900)setIndex(0); setPlaying(!playing); }}>{playing?"Пауза":"Воспроизвести"}</button><input aria-label="Время эксперимента" type="range" min="0" max="900" value={index} onChange={e=>setIndex(Number(e.target.value))} className="w-full" /></div>
    <p className="mt-4 border-t pt-4 text-xs leading-5 text-muted-foreground">9 мух, 66 областей; показаны средние по повторениям и мухам или отдельной мухе. Стимул и сигнал интерполированы авторами на 10 Гц; время начинается с первой точки файла, не обязательно с начала исходного опыта. Световая панель не передаёт фактическую спектральную яркость экрана. Данные загружены пользователем; условия их повторного распространения не подтверждены. <a href={data.paper} target="_blank" rel="noreferrer" className="underline">Статья Ketkar и соавт. ↗</a> · <a href={data.source} target="_blank" rel="noreferrer" className="underline">Источник данных ↗</a></p>
    </>}
  </section>;
}
