# Повторение сравнения

[Открыть описание и итоги](README.md). Для просмотра достаточно compare.html или двойного щелчка по OPEN-128.bat в папке репозитория.

Для пересчёта использовались Linux CPU и Node.js 24.22.3 без сторонних библиотек. Нужна полная копия репозитория. Соседние fly-recall и fly-memory содержат исходный граф, описание предыдущей выборки и генераторы. Команды для терминала из папки fly-128 ниже. Если локальный файл Tiny Shakespeare сохранился после прошлых запусков, его можно использовать вместо загрузки. Проверяется исходный SHA-256 `86c4e6aa9db7c042ec79f339dcb96d42b0075e16b8fc2e86bf0ca57e2dc565ed`.

```sh
mkdir -p local
curl -fL https://raw.githubusercontent.com/karpathy/char-rnn/master/data/tinyshakespeare/input.txt -o local/input.txt
node run.js local/input.txt > local/base.json
node run.js local/input.txt --compact > local/extra.json
cmp results.json local/base.json
cmp packed85.json local/extra.json
node stats.js
node stats.js --compact
TEXT=local/input.txt node --test test.cjs
node build.js local/compare.html
```

cmp предполагает ту же версию Node.js, порядок байтов и окончания строк. Время выводится в stderr и в результаты не включается. Скрипты отчёта, тестов и сборки читают зафиксированные в Git файлы results.json и packed85.json. Контрольные суммы массивов кодов хранятся в digest, исходных разбиений в hash. Поле pairs содержит битовые маски правильных ответов по запросам после порога. Первый бит каждого байта соответствует младшему разряду.

Тест проверяет старые разбиения для обоих языков при заданной переменной TEXT. Без неё пересоздаётся только русская выборка. Для проверки интерфейса нужен Playwright с установленным Chromium. Запуск `node test-page.cjs` читает compare.html из текущей папки. При необходимости укажите путь к браузеру в переменной CHROMIUM. В облаке содержимое HTML загружено через setContent в Chromium без доступа в интернет. Проверяются совпадение всех четырёх массивов кодов с русским повтором 601, фильтры, примеры, ввод запроса и ширина страницы на экране 375 пикселей. Запуск BAT на Windows не проверялся.
