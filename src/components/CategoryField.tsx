import { ChevronDown } from 'lucide-react';
import { useId, useState } from 'react';
import { useApp, useCategories } from '../app/AppContext';
import { categoryNameError } from '../domain/category';
import styles from './CategoryField.module.css';
import { Field } from './Field';
import fieldStyles from './Field.module.css';

const NEW = 'new';

/**
 * The category chosen in a form, or the name of one to make. It is only made when the form is saved, so that a name
 * typed there cannot be forgotten, and closing the form leaves nothing behind.
 */
export function useCategoryChoice(initial: string | null) {
  const { categoryService, run } = useApp();
  const categories = useCategories() ?? [];
  const [id, setId] = useState(initial);
  const [newName, setNewName] = useState<string | null>(null);
  const error = newName === null ? null : categoryNameError(newName, categories);

  /** Resolves to the chosen id, or to undefined if the new category could not be saved. */
  async function save(): Promise<string | null | undefined> {
    if (newName === null) return id;
    const creating = categoryService.create(newName);
    if (!(await run(creating))) return undefined;
    const made = await creating;
    setId(made);
    setNewName(null);
    return made;
  }
  return { categories, id, setId, newName, setNewName, error, save };
}

interface Props {
  choice: ReturnType<typeof useCategoryChoice>;
  showError: boolean;
}

export function CategoryField({ choice: { categories, id, setId, newName, setNewName, error }, showError }: Props) {
  const selectId = useId();
  // A habit can still point to a category that was deleted.
  const value = newName !== null ? NEW : categories.some((category) => category.id === id) ? id! : '';

  return (
    <div>
      <label className={fieldStyles.label} htmlFor={selectId}>Category</label>
      <div className={styles.select}>
        <select id={selectId} className={fieldStyles.input} value={value}
          onChange={({ target }) => {
            setNewName(target.value === NEW ? '' : null);
            if (target.value !== NEW) setId(target.value || null);
          }}>
          <option value="">None</option>
          {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          <option value={NEW}>New category</option>
        </select>
        <ChevronDown size={18} aria-hidden />
      </div>
      {newName !== null && (
        <div className={styles.name}>
          <Field label="Name of the new category" value={newName} error={(showError && error) || undefined} placeholder="Morning" maxLength={24}
            autoCapitalize="sentences" onChange={setNewName} />
        </div>
      )}
    </div>
  );
}
