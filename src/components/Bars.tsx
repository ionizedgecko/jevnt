interface Props {
  length: number; done: number;
  /** Antall lave søyler først, for rolig start. */
  easy: number;
  /** Marker neste økt. Brukes på «I dag». */
  next?: boolean;
  label: string;
}

/** Én søyle per økt i perioden. */
export function Bars({ length, done, easy, next, label }: Props) {
  return (
    <div class="bars" role="img" aria-label={label}>
      {Array.from({ length }, (_, i) => (
        <i key={i} class={`${i < easy ? 'low' : ''} ${i < done ? (next ? 'past' : 'on') : next && i === done ? 'on' : next && i < easy ? 'easy' : ''}`} />
      ))}
    </div>
  );
}
