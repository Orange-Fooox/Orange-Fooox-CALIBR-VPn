# Игровые изображения карт «Калибр»

Визуальные материалы в интерфейсе КАЛИБР VPN берутся с официального сайта игры и его CDN. Приложение использует их как фоновые изображения операций; они не обозначают географическое расположение VPN-узла.

## Источники

| Карта | Официальная публикация | Изображение для интерфейса |
|---|---|---|
| Космодром | https://playcaliber.com/ru/news/952/karta-kosmodrom-osobennosti-skrinshoty-i-video/ | https://cdn-ws.playcaliber.com/media/news/2024/06/05/Screen_5.jpg |
| Замёрзший город | https://playcaliber.com/ru/news/758/karta-zamiorzshii-gorod-osobennosti-skrinshoty-i-video/ | https://cdn-ws.playcaliber.com/media/news/2023/12/11/Screen1.jpg |
| Радар | https://playcaliber.com/ru/news/373/karta-radar-osobennosti-skrinshoty-i-video/ | https://cdn-ws.playcaliber.com/media/news/2022/07/06/scr1.jpg |
| Переправа | https://playcaliber.com/ru/news/229/karta-pereprava-osobennosti-skrinshoty-i-video/ | https://cdn-ws.playcaliber.com/media/news/2021/09/20/04.jpg |

## Важно

Скрипт `node scripts/download-map-assets.js` скачивает выбранные JPEG с официального CDN в `assets/maps/` и дублирует их в `android/app/src/main/assets/assets/maps/`. Windows-сборка запускает скрипт автоматически. Android workflow также выполняет его перед сборкой APK. Перед распространением приложения нужно отдельно проверить условия использования и разрешение правообладателя на включение изображений в дистрибутив.
