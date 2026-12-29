import styles from "./desk.module.css";

const studio = {
  bull: "Brass bull", jarvis: "Jarvis", crt: "Mini CRT", matcha: "Matcha bowl",
  tee: "Golf ball & tee", denim: "Selvedge jeans", tablet: "Tablet", shoe: "Running shoe",
  knight: "Chess knight", boots: "Cowboy boots",
};
const fixed = {
  bonsai: "Bonsai", coffee: "Coffee mug", display: "Monitor", keyboard: "Keyboard",
  mouse: "Mouse", notebook: "Notebook", pen: "Pen", chair: "Chair",
};
const extras = {
  camera: "Camera", print: "Riverfront print", building: "City print", golf: "Golf ball", vinyl: "Vinyl record",
};

const icons = {
  cube: "M12 2 21 7v10l-9 5-9-5V7z M3 7l9 5 9-5 M12 12v10",
  layers: "M12 3 2 8l10 5 10-5z M2 12l10 5 10-5 M2 16l10 5 10-5",
  rain: "M5 15a4 4 0 0 1 1-7.9A6 6 0 0 1 17.5 8a3.5 3.5 0 0 1 1 6.9 M9 14l-1 3 M14 14l-1 3 M17 18l-1 3 M11 19l-.7 2",
  height: "M3 11h12 M5 11v9 M13 11v9 M19 4v16 M16 7l3-3 3 3 M16 17l3 3 3-3",
  lamp: "M9 17h6 M10 21h4 M9 14.5C9 12 6 11 6 8a6 6 0 0 1 12 0c0 3-3 4-3 6.5",
  reset: "M4 4v6h6 M4 10a8.5 8.5 0 1 1 .7 6",
  back: "M20 12H4 M11 5l-7 7 7 7",
  previous: "M15 5l-7 7 7 7",
  next: "M9 5l7 7-7 7",
  close: "M6 6l12 12 M18 6 6 18",
  up: "M6 15l6-6 6 6",
};

function Icon({ name }: { name: keyof typeof icons }) {
  return (
    <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d={icons[name]} />
    </svg>
  );
}

export function DeskTools() {
  return (
    <div className={styles.tools} id="desk-tools">
      <div id="objects">
        <div className={styles.dock} role="group" aria-label="Desk controls">
          <button type="button" id="browse" aria-expanded="false" aria-controls="picker" className={styles.browse} suppressHydrationWarning>
            <Icon name="cube" /> Objects <Icon name="up" />
          </button>
          <button type="button" data-action="collection" aria-label="Next collection"><Icon name="layers" /></button>
          <button type="button" data-action="weather" aria-label="Change weather"><Icon name="rain" /></button>
          <button type="button" data-action="height" aria-label="Lower desk"><Icon name="height" /></button>
          <button type="button" data-action="reset" aria-label="Reset camera"><Icon name="reset" /></button>
        </div>
        <section id="picker" hidden className={styles.picker} aria-labelledby="collection-name" suppressHydrationWarning>
          <div className={styles.pickerTitle}>
            <strong id="collection-name">Studio</strong>
            <button type="button" data-item="lamp" aria-pressed="true" className={styles.lamp}>
              <Icon name="lamp" /> Lamp
            </button>
            <button type="button" id="close-picker" aria-label="Close objects"><Icon name="close" /></button>
          </div>
          <p>Drag to orbit. Pinch or scroll to zoom.</p>
          <div id="choices" className={styles.choices}>
            {Object.entries({ ...studio, ...extras, ...fixed }).map(([id, name]) => (
              <button key={id} type="button" data-item={id} hidden={id in extras}>{name}</button>
            ))}
          </div>
        </section>
      </div>
      <div id="inspection" hidden className={styles.dock} role="group" aria-label="Object controls">
        <button type="button" data-action="back" aria-label="Back to desk" className={styles.back}>
          <Icon name="back" /> Desk
        </button>
        <button type="button" data-action="previous" aria-label="Previous object"><Icon name="previous" /></button>
        <span id="item-name" className={styles.itemName} />
        <button type="button" data-action="next" aria-label="Next object"><Icon name="next" /></button>
      </div>
      {/* These controls can already be in use before React hydrates the page. */}
      <div id="preparing" role="status" className={styles.notice} hidden suppressHydrationWarning>Preparing the 3D desk…</div>
      <div id="notice" className={styles.notice} aria-hidden="true" hidden />
    </div>
  );
}
