import { createFileRoute } from "@tanstack/react-router";
import EnglishLab from "@/components/EnglishLab";

// Client-only: progress is read from localStorage on first render.
export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "English Lab" },
      { name: "description", content: "Practica los ejercicios del Workbook por unidades y repasa tus errores." },
    ],
  }),
  component: EnglishLab,
});
