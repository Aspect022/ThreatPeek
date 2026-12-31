import '@testing-library/jest-dom'

// jsdom has no ResizeObserver, which the switch and select components need
global.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
