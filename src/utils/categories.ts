// Centralna lista kategorii wykorzystywana w kreatorze/edytorze zestawów oraz w filtrze ekranu Explore.
export const CATEGORIES = [
  'English',
  'Spanish',
  'German',
  'French',
  'Italian',
  'Polish',
  'Japanese',
  'Other',
] as const;

export type Category = (typeof CATEGORIES)[number];
