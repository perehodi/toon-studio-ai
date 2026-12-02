// Adapter contracts only. No API credentials, paid requests, or fake generation.
// Real providers must be called through a private backend, never from public GitHub Pages.
export const adapters = [
  {
    id: "local",
    name: "Локальный 2D-движок",
    status: "Работает",
    description:
      "Бесплатная программная анимация, раскадровка и сохранение состояния.",
  },
  {
    id: "wan",
    name: "Wan",
    status: "Не подключён",
    description:
      "Будущий адаптер text-to-video / image-to-video через сервер с GPU или совместимый API.",
  },
  {
    id: "seedance",
    name: "Seedance",
    status: "Не подключён",
    description:
      "Будущий адаптер к официально доступному API; перед запросом проверка цены и согласие.",
  },
  {
    id: "omni",
    name: "Omni Flash",
    status: "Не подключён",
    description:
      "Будущий адаптер после уточнения провайдера и документации его API.",
  },
];
export const videoJobShape = {
  provider: "local|wan|seedance|omni",
  prompt: "",
  referenceImages: [],
  aspect: "16:9|9:16",
  durationSeconds: 8,
  sceneId: "",
  characterIds: [],
  locationId: "",
  allowPaid: false,
};
