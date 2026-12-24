import "dotenv/config";

export const PORT = +process.env.PORT || 3001;

export const USER_ROLE = { p: "player", f: "farmer", a: "admin" };
