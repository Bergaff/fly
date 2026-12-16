# Как повторить расчёты

Для просмотра достаточно открыть [отчёт](README.md) и графики [слуха](hearing.png) и [торможения](transfer.png). Файлы JSON содержат результаты, CSV содержит приближённые значения с рисунка. Команды ниже нужны только для пересчёта.

Расчёт проверен в Linux на CPU с Python 3.12.14. Используйте отдельную копию репозитория и виртуальное окружение. Скрипты записывают одноимённые результаты в текущую папку. Все команды выполняются из song-hearing. Папка DATA должна находиться вне репозитория.

Для тестов и графика достаточно первой группы команд, данных коннектома не требуется.

```sh
python -m pip install -r ../male-song/requirements.txt Pillow==12.3.0 matplotlib==3.11.2
python test_hearing.py
python plot.py
```

Для полной проверки укажите путь к DATA и поместите в её корень три файла MaleCNS из [инструкции предыдущей серии](../male-song/REPRODUCE.md). Таблица Baker нужна только для проверки источников. Рисунки eLife нужны для повторного считывания пиков и сравнения со средними. Скрипты проверяют контрольные суммы. Новое сжатие JPEG или изменение окончаний строк CSV приведёт к ошибке проверки.

```sh
export DATA=/path/to/data
mkdir -p "$DATA/baker/plots/cb_ms"
curl -fL https://cdn.elifesciences.org/articles/08477/elife-08477-fig5-figsupp1-v1.jpg -o "$DATA/fs-hi.jpg"
curl -fL https://cdn.elifesciences.org/articles/08477/elife-08477-fig6-v1.jpg -o "$DATA/zhou6.jpg"
curl -fL https://raw.githubusercontent.com/rkp8000/7UN3_1N_DR0P_0U7/55043df906be08cefe212753b7a991b2e2c99f3d/plots/cb_ms/cell_tuning_model_table.csv -o "$DATA/baker/plots/cb_ms/cell_tuning_model_table.csv"
python ../male-song/prepare.py "$DATA" "$DATA/brain"
python read_peaks.py "$DATA/fs-hi.jpg"
python direct.py "$DATA/brain" "$DATA/local.npy" > direct.json
python audit.py "$DATA"
python transfer.py "$DATA/brain" > transfer.json
python check_stable.py "$DATA/brain" "$DATA/local.npy" > stable.json
python paired.py "$DATA/brain" > paired.json
python inhibition.py "$DATA/brain" > inhibition.json
python extended.py "$DATA/brain" > extended.json
python social_check.py "$DATA/brain" > social.json
python recurrence.py "$DATA/brain" > recurrence.json
python plot.py
python test_hearing.py
```

Для проверки ручного считывания [рис. 6B Deutsch и соавт.](https://cdn.ncbi.nlm.nih.gov/pmc/blobs/a5a7/6885007/fead81790a82/nihms-1058036-f0007.jpg) используйте исходный JPEG с SHA-256 `053591ff0816a932e3f0b119936c3c5fbc0a14e4cf4faf96a1597d7b02f539bf`. Координаты центров и нуля шкалы записаны в функции social в audit.py. Это отношение средних высот к высоте при 36 мс. Старые результаты читаются из male-song/primary, male-song/extension и male-song/extra.json без перезаписи.

В JSON индексы наборов начинаются с нуля. В social.json и recurrence.json порядок слуховых условий в массивах отдельных прогонов равен 36, 16, 76, 56, 96 мс, затем для восьми условий идут нерегулярный ритм, pIP10 и DNa02. Сводные кривые расположены по возрастанию интервала. В inhibition.json и extended.json четверки содержат интервал, номер повтора, исходное число спайков vPN1 и число после отключения. Пропуски соответствуют остановке по лимиту.
