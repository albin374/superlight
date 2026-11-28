import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env from backend folder or process environment
dotenv.config({ path: path.join(__dirname, '.env') });

const isMySQLConfigured = !!(process.env.MYSQL_HOST || process.env.DATABASE_URL);

let dbInstance = null;
let initDbFunc = null;

if (isMySQLConfigured) {
  const mysql = await import('mysql2/promise');

  console.log(`[Database] Connecting to Aiven MySQL Cloud Database at ${process.env.MYSQL_HOST || 'via URL'}...`);

  const pool = mysql.default.createPool({
    host: process.env.MYSQL_HOST,
    port: Number(process.env.MYSQL_PORT) || 3306,
    user: process.env.MYSQL_USER || 'avnadmin',
    password: process.env.MYSQL_PASSWORD,
    database: process.env.MYSQL_DATABASE || 'defaultdb',
    ssl: {
      rejectUnauthorized: false
    },
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000
  });

  const formatArgs = (args) => {
    if (!args || args.length === 0) return [];
    if (args.length === 1 && Array.isArray(args[0])) return args[0];
    return args;
  };

  dbInstance = {
    isMySQL: true,
    pool,
    prepare: (sql) => ({
      all: async (...args) => {
        const [rows] = await pool.query(sql, formatArgs(args));
        return rows;
      },
      get: async (...args) => {
        const [rows] = await pool.query(sql, formatArgs(args));
        return rows[0] || null;
      },
      run: async (...args) => {
        const [result] = await pool.query(sql, formatArgs(args));
        return {
          lastInsertRowid: result.insertId,
          insertId: result.insertId,
          changes: result.affectedRows,
          affectedRows: result.affectedRows
        };
      }
    }),
    exec: async (sql) => {
      await pool.query(sql);
    }
  };

  initDbFunc = async () => {
    try {
      const [res] = await pool.query('SELECT 1 as connected');
      console.log(' [Aiven MySQL] Cloud database connected and verified successfully!');
      
      // Ensure persistent uploaded_files table exists
      await pool.query(`
        CREATE TABLE IF NOT EXISTS uploaded_files (
          id INT AUTO_INCREMENT PRIMARY KEY,
          filename VARCHAR(255) UNIQUE NOT NULL,
          mime_type VARCHAR(100) NOT NULL,
          file_data LONGBLOB NOT NULL,
          size INT NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      // Ensure customer users table exists
      await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
          id INT AUTO_INCREMENT PRIMARY KEY,
          username VARCHAR(100) UNIQUE NOT NULL,
          email VARCHAR(255) UNIQUE NOT NULL,
          password VARCHAR(255) NULL,
          name VARCHAR(255),
          phone VARCHAR(50),
          avatar TEXT,
          google_id VARCHAR(255),
          role VARCHAR(50) DEFAULT 'customer',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      // Add google_id, avatar and make password nullable if table already existed
      try {
        const [existingCols] = await pool.query('SHOW COLUMNS FROM users');
        const colNames = existingCols.map(c => c.Field);
        if (!colNames.includes('google_id')) {
          await pool.query('ALTER TABLE users ADD COLUMN google_id VARCHAR(255) NULL');
          console.log(' [Aiven MySQL] Added google_id column to users table');
        }
        if (!colNames.includes('avatar')) {
          await pool.query('ALTER TABLE users ADD COLUMN avatar TEXT NULL');
          console.log(' [Aiven MySQL] Added avatar column to users table');
        }
        const pwdCol = existingCols.find(c => c.Field === 'password');
        if (pwdCol && pwdCol.Null === 'NO') {
          await pool.query('ALTER TABLE users MODIFY COLUMN password VARCHAR(255) NULL');
          console.log(' [Aiven MySQL] Updated password column to allow NULL for OAuth users');
        }

        // Ensure is_deleted and deleted_at columns exist for soft deletes
        const softDeleteTables = ['users', 'products', 'categories', 'brands', 'inquiries'];
        for (const tbl of softDeleteTables) {
          try {
            const [cols] = await pool.query(`SHOW COLUMNS FROM \`${tbl}\``);
            const names = cols.map(c => c.Field);
            if (!names.includes('is_deleted')) {
              await pool.query(`ALTER TABLE \`${tbl}\` ADD COLUMN is_deleted TINYINT(1) NOT NULL DEFAULT 0`);
              console.log(` [Aiven MySQL] Added is_deleted column to ${tbl}`);
            }
            if (!names.includes('deleted_at')) {
              await pool.query(`ALTER TABLE \`${tbl}\` ADD COLUMN deleted_at DATETIME NULL DEFAULT NULL`);
              console.log(` [Aiven MySQL] Added deleted_at column to ${tbl}`);
            }
          } catch (tErr) {
            console.warn(`⚠️ [Aiven MySQL] Soft delete column check for ${tbl}:`, tErr.message);
          }
        }

        // Ensure products.brand is nullable
        try {
          const [pCols] = await pool.query('SHOW COLUMNS FROM products');
          const brandCol = pCols.find(c => c.Field === 'brand');
          if (brandCol && brandCol.Null === 'NO') {
            await pool.query("ALTER TABLE products MODIFY COLUMN brand VARCHAR(100) NULL DEFAULT ''");
          }
        } catch (bErr) {}

        // Ensure orders.user_id exists
        try {
          const [oCols] = await pool.query('SHOW COLUMNS FROM orders');
          const oNames = oCols.map(c => c.Field);
          if (!oNames.includes('user_id')) {
            await pool.query('ALTER TABLE `orders` ADD COLUMN user_id INT NULL DEFAULT NULL');
            console.log(' [Aiven MySQL] Added user_id column to orders');
          }
        } catch (oErr) {}

        // Ensure banners table exists
        try {
          await pool.query(`
            CREATE TABLE IF NOT EXISTS banners (
              id INT AUTO_INCREMENT PRIMARY KEY,
              image_url VARCHAR(500) NOT NULL,
              mobile_image_url VARCHAR(500) NULL,
              title VARCHAR(255) NULL,
              link_url VARCHAR(500) NULL,
              sort_order INT DEFAULT 0,
              is_active TINYINT(1) DEFAULT 1,
              created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
          `);
          const [bRows] = await pool.query('SELECT count(*) as count FROM banners');
          if (bRows[0].count === 0) {
            await pool.query(`
              INSERT INTO banners (image_url, mobile_image_url, title, sort_order) VALUES
              ('/home page banner 1.png', '/Sunlit Modern Dining Kitchen.png', 'Modern Dining Kitchen Solutions', 1),
              ('/home page banner 2.png', '/Sunlit Luxury Kitchen with Skyline Views.png', 'Luxury Architectural Lighting', 2),
              ('/Warm Modern Open-Plan Interior.png', '/Luxurious Warm-Toned Open-Plan Interior.png', 'Warm Modern Interior Ambiance', 3)
            `);
          }
        } catch (banErr) {}

        // Ensure contact_details table exists
        try {
          await pool.query(`
            CREATE TABLE IF NOT EXISTS contact_details (
              id INT AUTO_INCREMENT PRIMARY KEY,
              address TEXT NOT NULL,
              map_url VARCHAR(1000) NULL,
              phone TEXT NOT NULL,
              whatsapp_number VARCHAR(100) NULL,
              email VARCHAR(255) NOT NULL,
              working_hours TEXT NOT NULL,
              working_hours_note VARCHAR(255) NULL,
              updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
          `);
          try {
            const [cdCols] = await pool.query('SHOW COLUMNS FROM contact_details');
            const cdNames = cdCols.map(c => c.Field);
            if (!cdNames.includes('whatsapp_number')) {
              await pool.query("ALTER TABLE contact_details ADD COLUMN whatsapp_number VARCHAR(100) NULL DEFAULT '+971 54 581 0080' AFTER phone");
            }
          } catch (cdColErr) {}
          const [cRows] = await pool.query('SELECT count(*) as count FROM contact_details');
          if (cRows[0].count === 0) {
            await pool.query(
              `INSERT INTO contact_details (address, map_url, phone, whatsapp_number, email, working_hours, working_hours_note) VALUES (?, ?, ?, ?, ?, ?, ?)`,
              [
                'Superlight Electricals, Rafi Centre,\nNaif - Deira, Dubai, UAE',
                'https://maps.app.goo.gl/obHWpxCkidafsqLu5',
                '+971 43298869',
                '+971 54 581 0080',
                'sales1@superlight.ae',
                'Monday - Saturday\n07:00AM - 10:00PM',
                '(Except Public Holidays)'
              ]
            );
          }
        } catch (cdErr) {}
      } catch (colErr) {
        console.warn('⚠️ [Aiven MySQL] Column check notice:', colErr.message);
      }
    } catch (err) {
      console.error('❌ [Aiven MySQL] Connection error:', err.message);
    }
  };

} else {
  // SQLite Fallback for local offline testing
  const { DatabaseSync } = await import('node:sqlite');
  const dbPath = path.join(__dirname, 'superlight.db');
  console.log(`[Database] Using local SQLite database at: ${dbPath}`);

  const sqliteDb = new DatabaseSync(dbPath);
  sqliteDb.exec('PRAGMA foreign_keys = ON;');
  sqliteDb.exec('PRAGMA journal_mode = WAL;');

  dbInstance = {
    isMySQL: false,
    sqliteDb,
    prepare: (sql) => {
      const stmt = sqliteDb.prepare(sql);
      return {
        all: async (...args) => {
          const flat = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
          return stmt.all(...flat);
        },
        get: async (...args) => {
          const flat = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
          return stmt.get(...flat);
        },
        run: async (...args) => {
          const flat = args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
          return stmt.run(...flat);
        }
      };
    },
    exec: async (sql) => {
      sqliteDb.exec(sql);
    }
  };

  initDbFunc = () => {
    sqliteDb.exec(`
      CREATE TABLE IF NOT EXISTS uploaded_files (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        filename TEXT UNIQUE NOT NULL,
        mime_type TEXT NOT NULL,
        file_data BLOB NOT NULL,
        size INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password TEXT,
        name TEXT,
        phone TEXT,
        avatar TEXT,
        google_id TEXT,
        role TEXT DEFAULT 'customer',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);
    try {
      const cols = sqliteDb.prepare("PRAGMA table_info('users')").all();
      const colNames = cols.map(c => c.name);
      if (!colNames.includes('google_id')) sqliteDb.exec('ALTER TABLE users ADD COLUMN google_id TEXT;');
      if (!colNames.includes('avatar')) sqliteDb.exec('ALTER TABLE users ADD COLUMN avatar TEXT;');

      const softDeleteTables = ['users', 'products', 'categories', 'brands', 'inquiries'];
      for (const tbl of softDeleteTables) {
        try {
          const tCols = sqliteDb.prepare(`PRAGMA table_info('${tbl}')`).all();
          const tNames = tCols.map(c => c.name);
          if (tNames.length > 0) {
            if (!tNames.includes('is_deleted')) sqliteDb.exec(`ALTER TABLE \`${tbl}\` ADD COLUMN is_deleted INTEGER DEFAULT 0;`);
            if (!tNames.includes('deleted_at')) sqliteDb.exec(`ALTER TABLE \`${tbl}\` ADD COLUMN deleted_at DATETIME;`);
          }
        } catch (te) {}
      }

      try {
        const oCols = sqliteDb.prepare("PRAGMA table_info('orders')").all();
        const oNames = oCols.map(c => c.name);
        if (oNames.length > 0 && !oNames.includes('user_id')) {
          sqliteDb.exec('ALTER TABLE `orders` ADD COLUMN user_id INTEGER;');
        }
      } catch (oe) {}

      try {
        sqliteDb.exec(`
          CREATE TABLE IF NOT EXISTS banners (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            image_url TEXT NOT NULL,
            mobile_image_url TEXT,
            title TEXT,
            link_url TEXT,
            sort_order INTEGER DEFAULT 0,
            is_active INTEGER DEFAULT 1,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
          );
        `);
        const bCount = sqliteDb.prepare('SELECT count(*) as count FROM banners').get().count;
        if (bCount === 0) {
          const stmt = sqliteDb.prepare('INSERT INTO banners (image_url, mobile_image_url, title, sort_order) VALUES (?, ?, ?, ?)');
          stmt.run('/home page banner 1.png', '/Sunlit Modern Dining Kitchen.png', 'Modern Dining Kitchen Solutions', 1);
          stmt.run('/home page banner 2.png', '/Sunlit Luxury Kitchen with Skyline Views.png', 'Luxury Architectural Lighting', 2);
          stmt.run('/Warm Modern Open-Plan Interior.png', '/Luxurious Warm-Toned Open-Plan Interior.png', 'Warm Modern Interior Ambiance', 3);
        }
      } catch (banErr) {}

      try {
        sqliteDb.exec(`
          CREATE TABLE IF NOT EXISTS contact_details (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            address TEXT NOT NULL,
            map_url TEXT,
            phone TEXT NOT NULL,
            whatsapp_number TEXT,
            email TEXT NOT NULL,
            working_hours TEXT NOT NULL,
            working_hours_note TEXT,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
          );
        `);
        try {
          const cdCols = sqliteDb.prepare("PRAGMA table_info('contact_details')").all();
          if (!cdCols.some(c => c.name === 'whatsapp_number')) {
            sqliteDb.exec("ALTER TABLE contact_details ADD COLUMN whatsapp_number TEXT DEFAULT '+971 54 581 0080';");
          }
        } catch (cdColErr) {}
        const cCount = sqliteDb.prepare('SELECT count(*) as count FROM contact_details').get().count;
        if (cCount === 0) {
          const cStmt = sqliteDb.prepare(
            'INSERT INTO contact_details (address, map_url, phone, whatsapp_number, email, working_hours, working_hours_note) VALUES (?, ?, ?, ?, ?, ?, ?)'
          );
          cStmt.run(
            'Superlight Electricals, Rafi Centre,\nNaif - Deira, Dubai, UAE',
            'https://maps.app.goo.gl/obHWpxCkidafsqLu5',
            '+971 43298869',
            '+971 54 581 0080',
            'sales1@superlight.ae',
            'Monday - Saturday\n07:00AM - 10:00PM',
            '(Except Public Holidays)'
          );
        }
      } catch (cdErr) {}
    } catch (e) {}
    console.log('[SQLite] Local database initialized with uploaded_files and users tables.');
  };
}

export const initDatabase = initDbFunc;
export default dbInstance;
