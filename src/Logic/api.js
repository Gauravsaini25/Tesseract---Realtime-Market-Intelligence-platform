const API_BASE_URL = 'http://localhost:3001/api';

export const fetchStockData = async (symbol) => {
    try {
        const response = await fetch(`${API_BASE_URL}/stock/${symbol}`);
        if (!response.ok) {
            throw new Error('Network response was not ok');
        }
        return await response.json();
    } catch (error) {
        console.error('Error fetching stock data:', error);
        throw error;
    }
};

export const analyzeStockWithAI = async (stockData) => {
    try {
        const response = await fetch(`${API_BASE_URL}/analyze`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(stockData),
        });
        if (!response.ok) {
            throw new Error('Network response was not ok');
        }
        return await response.json();
    } catch (error) {
        console.error('Error analyzing stock:', error);
        throw error;
    }
};

export const analyzeEvent = async (eventText, stocks) => {
    try {
        const response = await fetch(`${API_BASE_URL}/analyze-event`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ event: eventText, stocks }),
        });
        if (!response.ok) {
            throw new Error('Network response was not ok');
        }
        return await response.json();
    } catch (error) {
        console.error('Error analyzing event:', error);
        throw error;
    }
};

export const fetchNodeInfo = async (symbol) => {
    try {
        const response = await fetch(`${API_BASE_URL}/node-info/${symbol}`);
        if (!response.ok) {
            throw new Error('Network response was not ok');
        }
        return await response.json();
    } catch (error) {
        console.error('Error fetching node info:', error);
        throw error;
    }
};
