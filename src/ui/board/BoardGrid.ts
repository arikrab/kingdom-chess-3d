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

      // Rank numbers only on the outer columns (left = col 0, right = col 7).
      if (col === 0 || col === 7) {
        const rank = document.createElement('span');
        rank.className = col === 0 ? 'coord coord-left' : 'coord coord-right';
        rank.textContent = String(8 - row);
        square.appendChild(rank);
      }

      grid.appendChild(square);
    }
  }
  return grid;
}
