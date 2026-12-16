const observations = [
  { date: "20211007", prep: "prep1", order: "before", value: 0.285387 },
  { date: "20211020", prep: "prep3", order: "before", value: 0.278045 },
  { date: "20211020", prep: "prep4", order: "before", value: 0.202783 },
  { date: "20211020", prep: "prep5", order: "before", value: 0.67644 },
  { date: "20211007", prep: "prep1", order: "after", value: 0.187664 },
  { date: "20211020", prep: "prep2", order: "after", value: 0.377219 },
  { date: "20211020", prep: "prep3", order: "after", value: 0.347129 },
  { date: "20211020", prep: "prep5", order: "after", value: 0.248623 },
] as const;
const means = (order: "before" | "after") => {
  const group = observations.filter((row) => row.order === order);
  return group.reduce((total, row) => total + row.value, 0) / group.length;
};
function download() {
  const payload = { schema: "fly-lab-taste-screenshot-v1", source: "https://elifesciences.org/articles/67844/figures", figure: "Figure 2—figure supplement 2—source data 1", transcription: "Manually transcribed from user screenshot, not independently verified against XLSX", species: "Drosophila larva", stimulus: "sucrose 500 mM before or after denatonium", unit: "ΔF/F0", limitations: "Each value is a response summary, not a time series. Pairing is not established here. No water control shown. Not behavioral prediction.", observations, arithmeticMeans: { before: means("before"), after: means("after") } };
  const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
  const a = document.createElement("a"); a.href = url; a.download = "fly-lab-larva-taste.json"; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export default function TasteObservations() {
  return <section className="border p-5" aria-label="Числовые результаты вкусового эксперимента">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><div className="font-mono text-[10px] text-muted-foreground">ИЗМЕРЕННЫЕ ЗНАЧЕНИЯ · ЛИЧИНКА · СКРИНШОТ</div><h3 className="mt-2 text-lg font-semibold">Сахароза до и после горького вещества</h3></div><button type="button" className="border px-3 py-2 text-xs hover:bg-secondary" onClick={download}>Сохранить данные · JSON</button></div>
    <p className="mt-3 text-sm leading-6 text-muted-foreground">Клетка C7: ответ на сахарозу 500 мМ до и после денатония 10 мМ. Значения ΔF/F₀ вручную переписаны с присланного скриншота таблицы; оригинальный XLSX ещё не сверен. Это личинка, не взрослая муха.</p>
    <div className="mt-5 grid gap-5 md:grid-cols-2">{(["before", "after"] as const).map((order) => <div key={order}><h4 className="text-sm font-semibold">{order === "before" ? "До денатония" : "После денатония"} · n = 4</h4><p className="mb-3 text-xs text-muted-foreground">Среднее: {means(order).toFixed(4)} ΔF/F₀</p><ul className="space-y-2">{observations.filter((row) => row.order === order).map((row) => <li key={`${row.date}-${row.prep}`} className="text-xs"><div className="flex justify-between gap-3"><span>{row.date} · {row.prep}</span><span className="font-mono">{row.value.toFixed(6)}</span></div><div className="mt-1 h-2 bg-secondary" aria-hidden="true"><div className="h-full bg-foreground" style={{ width: `${row.value * 100}%` }} /></div></li>)}</ul></div>)}</div>
    <p className="mt-5 border-t pt-4 text-xs leading-5 text-muted-foreground">Полоса показывает значение по шкале 0–1; каждое число — результат отдельной строки, не график во времени. Сопоставление строк как пар здесь не установлено, вода в этом фрагменте не показана. Разность средних сама по себе не доказывает эффект или поведение. Авторы сообщают об отсутствии статистически значимого различия; новый статистический тест не выполнялся. <a href="https://elifesciences.org/articles/67844/figures" target="_blank" rel="noreferrer" className="underline">Maier и соавт., рисунок 2—supplement 2 ↗</a></p>
  </section>;
}
