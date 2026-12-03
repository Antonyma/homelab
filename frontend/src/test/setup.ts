import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// Registra los matchers de jest-dom en el expect de Vitest. Al estar este
// archivo incluido en tsconfig, sus tipos aplican a todo el proyecto.
import "@testing-library/jest-dom/vitest";

// Vitest no expone los globals que React Testing Library usa para limpiar
// automáticamente entre pruebas, así que lo hacemos explícito.
afterEach(cleanup);
