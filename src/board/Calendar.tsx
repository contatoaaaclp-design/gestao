import { useState } from "react";
import type { Board, Item } from "../../shared/model";
import { statusClass } from "./status";
export function Calendar({
  items,
  open,
  event,
}: {
  items: Item[];
  open: (id: string) => void;
  event?: Board;
}) {
  const [month, setMonth] = useState(() =>
    event?.eventStart
      ? new Date(event.eventStart + "T12:00:00-03:00")
      : new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const y = month.getFullYear(),
    m = month.getMonth(),
    offset = (new Date(y, m, 1).getDay() + 6) % 7,
    days = new Date(y, m + 1, 0).getDate();
  return (
    <section className="calendar">
      <header>
        <button
          className="secondary small"
          onClick={() => setMonth(new Date(y, m - 1, 1))}
        >
          Anterior
        </button>
        <h2>
          {month.toLocaleDateString("pt-BR", {
            month: "long",
            year: "numeric",
          })}
        </h2>
        <button
          className="secondary small"
          onClick={() => setMonth(new Date(y, m + 1, 1))}
        >
          Próximo
        </button>
      </header>
      <div className="calendar-grid">
        {["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((d) => (
          <strong key={d}>{d}</strong>
        ))}
        {Array.from({ length: Math.ceil((offset + days) / 7) * 7 }, (_, n) => {
          const day = n - offset + 1,
            date = `${y}-${String(m + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          return (
            <div className={day < 1 || day > days ? "outside" : ""} key={n}>
              {day > 0 && day <= days && (
                <>
                  <span>{day}</span>
                  {event?.eventStart &&
                    event?.eventEnd &&
                    date >= event.eventStart &&
                    date <= event.eventEnd && (
                      <span className="confirmed-event">
                        {event.name} · data confirmada
                      </span>
                    )}
                  {items
                    .filter((i) => i.due === date)
                    .map((i) => (
                      <button
                        className={statusClass(i.status)}
                        key={i.id}
                        onClick={() => open(i.id)}
                      >
                        {i.name}
                      </button>
                    ))}
                </>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
