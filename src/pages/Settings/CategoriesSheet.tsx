import { ArrowDown, ArrowUp, ChevronRight, Plus } from 'lucide-react';
import { useState } from 'react';
import { useApp, useCategories, useHabits } from '../../app/AppContext';
import { Failed } from '../../components/Failed';
import { Field } from '../../components/Field';
import { plural } from '../../components/habitText';
import { Sheet, useCloseSheet } from '../../components/Sheet';
import { useToast } from '../../components/Toast';
import { categoryNameError, type Category } from '../../domain/category';
import styles from './CategoriesSheet.module.css';

/** The categories in their order. A tap on one renames or deletes it. */
export function CategoriesSheet({ onClose }: { onClose: () => void }) {
  const { categoryService, run } = useApp();
  const categories = useCategories() ?? [];
  const habits = useHabits() ?? [];
  const [open, setOpen] = useState<Category | 'new' | null>(null);

  function move(from: number, to: number) {
    const ids = categories.map(({ id }) => id);
    ids.splice(to, 0, ...ids.splice(from, 1));
    void run(categoryService.reorder(ids));
  }

  return (
    <Sheet title="Categories" onClose={onClose} short>
      {categories.length === 0 && <p className={styles.text}>Group your habits on Today and in Progress, such as Morning or Work.</p>}
      <ul>
        {categories.map((category, i) => (
          <li key={category.id} className={styles.category}>
            <button type="button" className={styles.name} aria-label={`Edit ${category.name}`} onClick={() => setOpen(category)}>
              <span>{category.name}</span><ChevronRight size={13} aria-hidden />
              <span className="muted">{plural(habits.filter(({ categoryId, archived }) => categoryId === category.id && !archived).length, 'habit')}</span>
            </button>
            <button type="button" className={styles.move} aria-label={`Move ${category.name} up`} disabled={i === 0} onClick={() => move(i, i - 1)}>
              <ArrowUp size={18} aria-hidden />
            </button>
            <button type="button" className={styles.move} aria-label={`Move ${category.name} down`} disabled={i === categories.length - 1} onClick={() => move(i, i + 1)}>
              <ArrowDown size={18} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className={`button ${styles.add}`} onClick={() => setOpen('new')}><Plus size={16} aria-hidden />New category</button>
      {open && (
        <Sheet title={open === 'new' ? 'New category' : 'Edit category'} onClose={() => setOpen(null)}>
          <CategoryForm category={open === 'new' ? null : open} others={categories.filter((other) => open === 'new' || other.id !== open.id)} />
        </Sheet>
      )}
    </Sheet>
  );
}

function CategoryForm({ category, others }: { category: Category | null; others: Category[] }) {
  const { categoryService, run } = useApp();
  const toast = useToast();
  const close = useCloseSheet();
  const [name, setName] = useState(category?.name ?? '');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const error = categoryNameError(name, others);

  async function change(work: () => Promise<unknown>) {
    if (busy) return false;
    setBusy(true);
    const saved = await run(work());
    setBusy(false);
    setFailed(!saved);
    if (saved) close();
    return saved;
  }
  function save() {
    setSubmitted(true);
    if (!error) void change(() => (category ? categoryService.rename(category, name) : categoryService.create(name)));
  }
  async function remove(old: Category) {
    if (await change(() => categoryService.delete(old))) toast(`${old.name} deleted`, () => void run(categoryService.undoDelete(old)));
  }

  return (
    <form className={styles.form} noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
      <Field label="Name" value={name} error={(submitted && error) || undefined} placeholder="Morning" maxLength={24} autoCapitalize="sentences" onChange={setName} />
      <button className="button primary" disabled={busy}>Save</button>
      {category && (
        <>
          <button type="button" className="button danger" disabled={busy} onClick={() => void remove(category)}>Delete</button>
          <p className="muted">Deleting a category keeps its habits and their history.</p>
        </>
      )}
      {failed && <Failed />}
    </form>
  );
}
