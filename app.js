const fs = require('fs');
const axios = require('axios');
const { XMLParser } = require('fast-xml-parser');
const iconv = require('iconv-lite');

// Класс для работы с API ЦБР
class CbrAPI {
    constructor(url) {
        this.url = url || 'https://cbr.ru/scripts/XML_val.asp?d=0';
    }

    // Метод для загрузки данных
    async loadData() {
        try {
            const response = await axios.get(this.url, {
                responseType: 'arraybuffer' // Получаем данные в виде буфера
            });
            const buffer = Buffer.from(response.data, 'binary');
            const decodedData = iconv.decode(buffer, 'windows-1251'); // Декодируем в windows-1251
            const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '' });
            const parsedData = parser.parse(decodedData);
            return parsedData;
        } catch (err) {
            console.error(`Ошибка загрузки данных: ${err.message}`);
            throw err;
        }
    }

    // Найти валюту по ID
    async getByItemID(id) {
        const data = await this.loadData();
        const currencies = data.Valuta.Item;
        if (!currencies) {
            console.error('Данные содержат некорректную структуру!');
            return null;
        }
        const foundCurrency = currencies.find(curr => curr.ID === id);
        return foundCurrency ? this.formatCurrency(foundCurrency) : null;
    }

    // Найти валюту по названию
    async getItemByName(name) {
        const data = await this.loadData();
        const currencies = data.Valuta.Item;
        if (!currencies) {
            console.error('Данные содержат некорректную структуру!');
            return null;
        }
        const foundCurrency = currencies.find(curr => curr.Name.trim().toLowerCase() === name.trim().toLowerCase());
        return foundCurrency ? this.formatCurrency(foundCurrency) : null;
    }

    // Найти валюты по диапазону номинала
    async getItemsByNominal(minNominal, maxNominal) {
        const data = await this.loadData();
        const currencies = data.Valuta.Item;
        if (!currencies) {
            console.error('Данные содержат некорректную структуру!');
            return [];
        }
        const filteredCurrencies = currencies.filter(
            curr => parseInt(curr.Nominal) >= minNominal && parseInt(curr.Nominal) <= maxNominal
        );
        return filteredCurrencies.map(curr => this.formatCurrency(curr));
    }

    formatCurrency(coin) {
        return {
            ID: coin.ID,
            Nominal: parseFloat(coin.Nominal),
            Name: coin.Name.trim(),
        };
    }
}

// Функция для генерации HTML-страницы
async function generateHTMLReport(apiInstance, filePath, results) {
    let content = '<html><head><meta charset="UTF-8"><title>Отчет по валютам</title></head>';
    content += '<body><h1>Отчёт по валютам</h1>';

    if (!Array.isArray(results)) {
        results = [results];
    }

    results.forEach(result => {
        if (result !== null) {
            content += `<p>ID: ${result.ID}, Номинал: ${result.Nominal}, Название: ${result.Name}</p>`;
        }
    });

    content += '</body></html>';

    fs.writeFileSync(filePath, content);
}

(async () => {
    const api = new CbrAPI();

    // Запускаем тестовые запросы
    const startTime = Date.now();

    const usdResult = await api.getByItemID('R01235');     // Доллар США (USD)
    const gbpResult = await api.getItemByName('Фунт стерлингов Соединенного королевства');
    const rangeResults = await api.getItemsByNominal(1, 10); // Валюты с номиналом от 1 до 10 единиц

    // Создаем отчёт
    await generateHTMLReport(api, './index.html', [...rangeResults, usdResult, gbpResult]);

    const elapsedTime = Date.now() - startTime;
    console.log(`Время выполнения: ${elapsedTime / 1000} сек.`);
})();