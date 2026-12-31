/** "Delete this? Keep it / Delete", in place of a pop-up's buttons. */
export default function DeleteButtons({ question, pending, onKeep, onDelete }: { question: string; pending: boolean; onKeep: () => void; onDelete: () => void }) {
  return (
    <>
      <p className="text-sm max-sm:basis-full sm:flex-1">{question}</p>
      <button type="button" onClick={onKeep} className="btn btn-secondary" autoFocus>
        Keep it
      </button>
      <button type="button" onClick={onDelete} disabled={pending} className="btn btn-danger">
        {pending ? "Deleting…" : "Delete"}
      </button>
    </>
  );
}
