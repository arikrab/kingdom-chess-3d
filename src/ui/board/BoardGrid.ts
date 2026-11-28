function makeLabel(className: string, text: string): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = className;
  span.textContent = text;
  return span;
}

/** One 2D 8×8 board grid for a single cube face. */
export function createBoardGrid(): HTMLElement {
  const grid = document.createElement('div');
  grid.className = 'board-grid';
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const square = document.createElement('div');
      const isLight = (row + col) % 2 === 0;
      square.className = isLight ? 'board-square light' : 'board-square dark';
      square.dataset.row = String(row);
      square.dataset.col = String(col);

      const file = String.fromCharCode(97 + col); // a..h
      const rank = 8 - row;

      // File letters along the TOP and BOTTOM edges.
      if (row === 0) {
        square.appendChild(makeLabel('coord coord-top', file));
      } else if (row === 7) {
        square.appendChild(makeLabel('coord coord-bottom', file));
      }

      // Rank numbers on the LEFT and RIGHT edges, centred vertically.
      if (col === 0) {
        square.appendChild(makeLabel('coord coord-left', String(rank)));
      } else if (col === 7) {
        square.appendChild(makeLabel('coord coord-right', String(rank)));
      }

      grid.appendChild(square);
    }
  }
  return grid;
}
