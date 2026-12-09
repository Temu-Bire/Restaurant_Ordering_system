export interface DishItem {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  ingredients: string[];
  price: number;
  imageUrl: string;
  category: string;
}
export interface HeroSlide {
  src: string;
  tag: string;
  title: string;
  description: string;
}
export const HERO_SLIDES: HeroSlide[] = [
  {
    src: "/LandingPage1.png",
    tag: "New",
    title: "Authentic Ethiopian Cuisine",
    description: "Traditional flavors freshly prepared with love and care.",
  },
  {
    src: "/LandingPage2.png",
    tag: "Special",
    title: "Teff Injera & Wots",
    description: "Slow-simmered wots with artisanal berbere and niter kibbeh.",
  },
  {
    src: "/LandingPage3.png",
    tag: "Popular",
    title: "Fresh Ingredients Daily",
    description: "100% pure teff injera fermented to perfection.",
  },
];
