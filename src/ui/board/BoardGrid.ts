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
      grid.appendChild(square);
    }
  }
  return grid;
}
