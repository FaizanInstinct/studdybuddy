import { useEffect, useRef, useState } from "react";

export default function DeleteDialog({ item, onCancel, onConfirm }) {
  const ref = useRef(null);
  const [removeTasks, setRemoveTasks] = useState(false);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog className="delete-dialog" ref={ref} aria-labelledby="delete-heading"
      aria-describedby="delete-description" onCancel={onCancel}>
      <h3 id="delete-heading">Delete {item.kind}?</h3>
      <p id="delete-description">“{item.title}” will be permanently deleted.
        {item.kind === "subject" && " Your notes, tasks, plans and study logs will keep their current subject labels."}
      </p>
      {item.count > 0 && <fieldset>
        <legend>Linked tasks ({item.count})</legend>
        <label><input type="radio" name="tasks" checked={!removeTasks} onChange={() => setRemoveTasks(false)} /> Keep tasks without a plan</label>
        <label><input type="radio" name="tasks" checked={removeTasks} onChange={() => setRemoveTasks(true)} /> Delete linked tasks too</label>
      </fieldset>}
      <div className="form-actions">
        <button autoFocus type="button" className="secondary-button" onClick={onCancel}>Cancel</button>
        <button type="button" className="primary-button" onClick={() => onConfirm(removeTasks)}>
          {removeTasks ? "Delete plan and tasks" : "Delete " + item.kind}
        </button>
      </div>
    </dialog>
  );
}
