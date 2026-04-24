import type { KeyboardEvent as ReactKeyboardEvent } from "react";

export type LineItemNavCol = "description" | "hsCode" | "origin" | "unitPrice" | "quantity" | "discount";

export function lineItemEditableColumnOrder(isInternational: boolean): LineItemNavCol[] {
  if (isInternational) {
    return ["description", "hsCode", "origin", "unitPrice", "quantity", "discount"];
  }
  return ["description", "unitPrice", "quantity", "discount"];
}

/**
 * Enter: نفس العمود → الصف التالي؛ آخر صف في العمود → أول صف في العمود التالي (يساراً في الواجهة العربية).
 */
export function onLineItemEnterKeyNavigate(
  e: ReactKeyboardEvent,
  rowIndex: number,
  col: LineItemNavCol,
  rowCount: number,
  isInternational: boolean,
): void {
  if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
  e.preventDefault();
  const cols = lineItemEditableColumnOrder(isInternational);
  const colIdx = cols.indexOf(col);
  if (colIdx < 0) return;

  if (rowIndex < rowCount - 1) {
    focusLineItemCell(cols[colIdx], rowIndex + 1);
    return;
  }
  if (colIdx < cols.length - 1) {
    focusLineItemCell(cols[colIdx + 1], 0);
  }
}

function focusLineItemCell(col: LineItemNavCol, row: number): void {
  document
    .querySelector<HTMLElement>(`[data-line-item-nav="${col}"][data-line-item-row="${row}"]`)
    ?.focus();
}
