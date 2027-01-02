import "dotenv/config";

export const PORT = +process.env.PORT || 3001;

// Nông trại tặng cho tài khoản mới
export const STARTER_PLOT_COUNT = 6;
export const STARTER_SEED_QUANTITY = 5;

export const USER_ROLE = { p: "player", f: "farmer", a: "admin" };
