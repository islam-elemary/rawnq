'use client';

/** تحديد الكل + زر حذف مع تأكيد (يعمل مع نموذج id="bulk-delete") */
export function SelectAll() {
  return (
    <input
      type="checkbox"
      aria-label="تحديد كل المنتجات"
      onChange={(e) => {
        document
          .querySelectorAll<HTMLInputElement>('input[name="ids"][form="bulk-delete"]')
          .forEach((cb) => (cb.checked = e.currentTarget.checked));
      }}
    />
  );
}

export function ConfirmDelete({ label, value, small }: { label: string; value?: string; small?: boolean }) {
  return (
    <button
      form="bulk-delete"
      name={value ? 'one' : undefined}
      value={value}
      className={`btn btn-sm ${small ? 'btn-outline' : ''}`}
      style={small ? { color: '#8c2f17', borderColor: '#e3b5a8' } : { background: '#8c2f17' }}
      onClick={(e) => {
        if (!value) {
          const n = document.querySelectorAll('input[name="ids"][form="bulk-delete"]:checked').length;
          if (!n) { e.preventDefault(); alert('حدد المنتجات أولًا'); return; }
          if (!confirm(`حذف ${n} منتج نهائيًا من المتجر؟`)) e.preventDefault();
        } else if (!confirm('حذف هذا المنتج نهائيًا من المتجر؟')) e.preventDefault();
      }}
    >
      {label}
    </button>
  );
}
