/**
 * Скрипт для создания/обновления администратора
 * 
 * Использование:
 * 1. Убедитесь, что базовая данных запущена
 * 2. Выполните: yarn create-admin
 * 3. Введите credentials из вывода скрипта
 * 
 * Скрипт создаст пользователя с email=admin@kovax.game и паролем admin1234
 * Если пользователь уже существует, будет обновлён только пароль
 */

import * as dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();
import { hashPassword } from "../server/rest/auth.ts";
import { DbService } from "../server/game/game/db.service.ts";

async function createAdmin() {
  const db = new DbService();
  
  try {
    const email = "admin@kovax.game";
    const password = "admin1234";
    
    const existing = await db.pool.query(
      "SELECT * FROM users WHERE email = $1",
      [email]
    );
    let userId: number;
  
    if (existing.rows.length > 0) {
      console.log(`User with email "${email}" already exists. Updating password...`);
      await db.pool.query(
        "UPDATE users SET \"passwordHash\" = $1 WHERE email = $2",
        [hashPassword(password), email]
      );
      userId = existing.rows[0].id;
      console.log(`Password updated for user ID ${userId}`);
    } else {
      const result = await db.pool.query(
        `INSERT INTO users (email, "passwordHash", nickname, "shipChoice", "musicVolume", "sfxVolume")
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [
          email,
          hashPassword(password),
          "Admin",
          null,
          0.45,
          0.55,
        ]
      );
      userId = result.rows[0].id;
      console.log(`Admin user created: ID=${userId}, email=${email}, password=${password}`);
    }
    

    
    console.log("\nLogin credentials:");
    console.log(`Email: ${email}`);
    console.log(`Password: ${password}`);
    console.log("\nYou can now login in the game!");
  } catch (error) {
    console.error("Error creating admin:", error);
  } finally {
    await db.close();
    process.exit(0);
  }
}

createAdmin();
