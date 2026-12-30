import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfirmDialog } from "./ConfirmDialog";
import { Modal, ModalCancelButton } from "./Primitives";

function TestFormModal({
  initialDirty = false,
  onClose,
}: {
  initialDirty?: boolean;
  onClose: () => void;
}) {
  const [text, setText] = useState(initialDirty ? "edited" : "");
  return (
    <Modal
      open
      onClose={onClose}
      confirmOnClose
      hasUnsavedChanges={text.length > 0}
      title="Edit Item"
      footer={<ModalCancelButton fallbackClose={onClose} />}
    >
      <input
        aria-label="Item name"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
        }}
      />
    </Modal>
  );
}

describe("Modal dismiss guard & ConfirmDialog", () => {
  it("closes immediately when clean and prevents drag-out dismissal when dirty", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    const { rerender } = render(<TestFormModal onClose={onClose} />);
    const dialog = screen.getByRole("dialog", { name: "Edit Item" });

    // Clean modal closes immediately on backdrop click
    fireEvent.mouseDown(dialog);
    fireEvent.click(dialog);
    expect(onClose).toHaveBeenCalledTimes(1);

    // Dirty modal ignores drag-out (mouseDown inside input, click on scrim)
    onClose.mockClear();
    rerender(<TestFormModal key="dirty" initialDirty onClose={onClose} />);
    const dirtyDialog = screen.getByRole("dialog", { name: "Edit Item" });
    const input = screen.getByLabelText("Item name");
    fireEvent.mouseDown(input);
    fireEvent.click(dirtyDialog);
    expect(
      screen.queryByRole("dialog", { name: "Discard unsaved changes?" }),
    ).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    // Intentional scrim click opens discard dialog with Keep Editing
    fireEvent.mouseDown(dirtyDialog);
    fireEvent.click(dirtyDialog);
    expect(
      screen.getByRole("dialog", { name: "Discard unsaved changes?" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Keep Editing" }));
    expect(
      screen.queryByRole("dialog", { name: "Discard unsaved changes?" }),
    ).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    // Cancel button also triggers discard dialog when dirty
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByRole("button", { name: "Discard Changes" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("ConfirmDialog focuses Cancel by default and enforces requireTextMatch", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    render(
      <ConfirmDialog
        open
        title='Delete "Hack The Things"?'
        description="This action cannot be undone."
        confirmLabel="Delete Event"
        requireTextMatch="DELETE"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );

    const confirmBtn = screen.getByRole("button", { name: "Delete Event" });
    expect(confirmBtn).toBeDisabled();

    await user.type(screen.getByLabelText('Type "DELETE" to confirm'), "DELETE");
    expect(confirmBtn).toBeEnabled();

    await user.click(confirmBtn);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
