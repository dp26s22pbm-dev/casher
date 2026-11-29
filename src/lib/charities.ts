export type Charity = { id: string; name: string; description: string; kind: "charity" | "anti-charity" };

// Penalties are recorded against these. Stripe collects the money into your
// account; disbursing to the organizations is a manual or batch step (see README).
export const CHARITIES: Charity[] = [
  { id: "red-cross", name: "American Red Cross", description: "Disaster relief and blood services.", kind: "charity" },
  { id: "doctors-without-borders", name: "Doctors Without Borders", description: "Emergency medical aid worldwide.", kind: "charity" },
  { id: "eff", name: "Electronic Frontier Foundation", description: "Digital civil liberties.", kind: "charity" },
  { id: "anti-cause", name: "A cause you oppose", description: "Anti-charity: the sting is that it funds something you dislike.", kind: "anti-charity" },
];

export const charityName = (id: string) => CHARITIES.find((c) => c.id === id)?.name ?? id;
export const isValidCharity = (id: string) => CHARITIES.some((c) => c.id === id);
