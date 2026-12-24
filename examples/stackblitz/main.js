import { convert, analyze } from '@voalc/markdown-studio';

const [input, format, output, notes] = ['input', 'format', 'output', 'notes'].map((id) =>
  document.getElementById(id)
);

input.value = `# Release notes

**Fast** and ~~old~~ new. >!Surprise!<

| Item | Qty |
| --- | --- |
| Pen | 10 |
`;

function update() {
  output.textContent = convert(input.value, format.value);
  // Compatibility notes exist for the Markdown flavors, not for txt, html or document.
  const list = analyze(input.value).flavors[format.value] ?? [];
  notes.replaceChildren(
    ...list.map((note) => {
      const item = document.createElement('li');
      item.textContent = `${note.label} (${note.level}): ${note.fallback}`;
      return item;
    })
  );
}

input.addEventListener('input', update);
format.addEventListener('change', update);
update();
