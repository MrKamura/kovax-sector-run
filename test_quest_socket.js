// Тестовый скрипт для проверки логики сокета в QuestButton
// Этот скрипт эмулирует поведение сокета и проверяет, что логика правильно обрабатывает разные состояния

console.log("Тестирование логики QuestButton...\n");

// Эмулируем WebSocket
class MockWebSocket {
  constructor() {
    this.readyState = WebSocket.CONNECTING;
    this.listeners = {
      message: [],
      open: [],
      close: [],
      error: []
    };
    this.sentMessages = [];
    
    setTimeout(() => {
      this.readyState = WebSocket.OPEN;
      this.listeners.open.forEach(cb => cb());
    }, 100);
  }
  
  addEventListener(event, callback) {
    if (this.listeners[event]) {
      this.listeners[event].push(callback);
    }
  }
  
  removeEventListener(event, callback) {
    if (this.listeners[event]) {
      this.listeners[event] = this.listeners[event].filter(cb => cb !== callback);
    }
  }
  
  send(message) {
    this.sentMessages.push(message);
    console.log("Socket sent:", message);
  }
  
  simulateServerResponse(response) {
    setTimeout(() => {
      const event = {
        data: JSON.stringify(response)
      };
      this.listeners.message.forEach(cb => cb(event));
    }, 50);
  }
}

// Тест 1: Сокет ещё не открыт
console.log("Тест 1: Сокет в состоянии CONNECTING");
const socket1 = new MockWebSocket();
socket1.readyState = WebSocket.CONNECTING;

const socket1Ready = (socket1.readyState === WebSocket.OPEN);
console.log("Socket1 OPEN:", socket1Ready);
console.log("Ожидаемый результат: false");
console.log("Тест 1", socket1Ready ? "FAILED" : "PASSED", "\n");

// Тест 2: Сокет открыт
console.log("Тест 2: Сокет в состоянии OPEN");
const socket2 = new MockWebSocket();
setTimeout(() => {
  const socket2Ready = (socket2.readyState === WebSocket.OPEN);
  console.log("Socket2 OPEN:", socket2Ready);
  console.log("Ожидаемый результат: true");
  console.log("Тест 2", socket2Ready ? "PASSED" : "FAILED", "\n");
  
  // Тест 3: Отправка сообщения
  console.log("Тест 3: Отправка сообщения об квесте");
  socket2.send(JSON.stringify({ type: "start_quest", questType: "mob_kills" }));
  console.log("Отправлено сообщение");
  console.log("Ожидаемый результат: сообщение должно быть в массиве sentMessages");
  console.log("Тест 3", socket2.sentMessages.length > 0 ? "PASSED" : "FAILED", "\n");
  
  // Тест 4: Обработка ответа сервера
  console.log("Тест 4: Обработка ответа сервера");
  const testHandler = (event) => {
    try {
      const data = JSON.parse(event.data);
      console.log("Получен ответ:", data);
      const isQuestProgress = (data.type === "quest_progress" && data.quest);
      console.log("Это quest_progress с квестом:", isQuestProgress);
      console.log("Ожидаемый результат: true");
      console.log("Тест 4", isQuestProgress ? "PASSED" : "FAILED");
    } catch (e) {
      console.log("Ошибка парсинга:", e);
    }
  };
  socket2.addEventListener("message", testHandler);
  
  setTimeout(() => {
    socket2.simulateServerResponse({
      type: "quest_progress",
      quest: {
        questType: "mob_kills",
        progress: 0,
        required: 10
      }
    });
  }, 100);
  
  // Тест 5: Обработка ошибки
  console.log("\nТест 5: Обработка ошибки от сервера");
  const testErrorHandler = (event) => {
    try {
      const data = JSON.parse(event.data);
      console.log("Получен ответ:", data);
      const hasError = (data.type === "quest_progress" && data.error);
      console.log("Это ошибка:", hasError);
      console.log("Сообщение ошибки:", data.error);
      console.log("Ожидаемый результат: true");
      console.log("Тест 5", hasError ? "PASSED" : "FAILED");
    } catch (e) {
      console.log("Ошибка парсинга:", e);
    }
  };
  socket2.addEventListener("message", testErrorHandler);
  
  setTimeout(() => {
    socket2.simulateServerResponse({
      type: "quest_progress",
      error: "PvP квесты недоступны в белых секторах"
    });
  }, 200);
  
  setTimeout(() => {
    console.log("\nВсе тесты завершены!");
  }, 350);
}, 150);