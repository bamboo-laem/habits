import { categoryNameError, type Category } from '../domain/category';
import type { HabitRepository } from './ports';

const inOrder = (categories: Category[]) => categories.map((category, order) => ({ ...category, order }));

/** The name as it will be saved. Throws an error with a message fit to show the user. */
function checkedName(name: string, others: Category[]): string {
  const problem = categoryNameError(name, others);
  if (problem) throw new Error(problem);
  return name.trim();
}

/** Habits point to their category, so none of this changes a habit. */
export class CategoryService {
  constructor(
    private readonly repository: HabitRepository,
    private readonly newId: () => string,
  ) {}

  /** Adds it at the end. Resolves to its id. */
  async create(name: string): Promise<string> {
    const id = this.newId();
    await this.repository.updateCategories((current) => inOrder([...current, { id, name: checkedName(name, current), order: 0 }]));
    return id;
  }

  async rename({ id }: Pick<Category, 'id'>, name: string) {
    await this.repository.updateCategories((current) => {
      const checked = checkedName(name, current.filter((category) => category.id !== id));
      return current.map((category) => (category.id === id ? { ...category, name: checked } : category));
    });
  }

  /** Saves the categories in the order given. */
  async reorder(ids: string[]) {
    await this.repository.updateCategories((current) => {
      const named = ids.flatMap((id) => current.find((category) => category.id === id) ?? []);
      return inOrder([...named, ...current.filter(({ id }) => !ids.includes(id))]);
    });
  }

  /** Its habits stay, without a category. They still point to it, so undoDelete brings everything back. */
  async delete({ id }: Pick<Category, 'id'>) {
    await this.repository.updateCategories((current) => current.filter((category) => category.id !== id));
  }

  async undoDelete(category: Category) {
    await this.repository.updateCategories((current) => {
      const others = current.filter(({ id }) => id !== category.id);
      const name = checkedName(category.name, others);
      return inOrder([...others.slice(0, category.order), { ...category, name }, ...others.slice(category.order)]);
    });
  }
}
