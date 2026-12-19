import express from 'express';
import pool from './db/pool.ts';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';

type Song = RowDataPacket & {
  id: number;
  title: string;
  artist_name: string;
  created_at?: Date;
}; 

type Listen = RowDataPacket & {
  listened_on: Date;
};

const app = express();
const PORT = 3000;

app.set('view engine', 'ejs');
app.use(express.static('public'));
app.use(express.urlencoded({extended: true}));

app.get('/', (req, res) => {
    res.render('index', {title:'ホーム'});
});

app.get('/about', (req, res) => {
    res.render('about', {title:'Earchiveについて'});
});

app.get('/songs', async(req, res) => {
    const [songs] = await pool.query<Song[]>(
        'SELECT id, title, artist_name FROM songs ORDER BY id DESC'
    );
    res.render('songs/index', {title: '曲一覧', songs});
});

app.get('/songs/new', (req, res) => {
    res.render('songs/new', {title: '曲を登録'});
});

app.post('/songs', async (req, res) => {
     const { title, artist_name } = req.body;
    const userId = 1; // 仮の値。Step 7でログイン中のユーザーに変える

    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();

        // 曲を登録する
        const [result] = await conn.query<ResultSetHeader>(
            'INSERT INTO songs (title, artist_name, user_id) VALUES (?, ?, ?)',
            [title, artist_name, userId]
        );
        const songId = result.insertId;

        // TODO 2: その曲の「聴いた記録」を今日の日付で登録する
       await conn.query(
            'INSERT INTO listens (song_id, listened_on) VALUES (?, CURDATE())',
            [songId]
        );  

        await conn.commit();
        res.redirect('/songs');
    } catch (err) {
        await conn.rollback();
        console.error(err);
        res.status(500).send('曲の登録に失敗しました');
    } finally {
        conn.release();
    }
});

app.get('/songs/:id', async (req, res) => {
    const{ id } = req.params;
    const [rows] = await pool.query<Song[]>('SELECT id, title, artist_name, created_at FROM songs WHERE id = ?', [id]);
    if(rows.length === 0){
        return res.status(404).send('曲が見つかりません');
    }
    const song = rows[0];
    const[listens] = await pool.query<Listen[]>(
        'SELECT listened_on FROM listens WHERE song_id = ? ORDER BY listened_on DESC',
        [id]
    );

    res.render('songs/show', {title: song.title, song, listens});
});

app.get('/songs/:id/edit', async (req, res) => {
    const{ id } = req.params;
    const [rows] = await pool.query<Song[]>('SELECT id, title, artist_name FROM songs WHERE id = ?', [id]);
    if(rows.length === 0){
        return res.status(404).send('曲が見つかりません');
    }
    const song = rows[0];
    res.render('songs/edit', {title: '曲を編集', song});
});

app.post('/songs/:id/update', async (req, res) => {
    const { id } = req.params;
    const { title, artist_name } = req.body;
    await pool.query('UPDATE songs SET title = ?, artist_name = ? WHERE id = ?',
        [title, artist_name, id]
    );
    res.redirect(`/songs/${id}`);
});

app.post('/songs/:id/listens', async(req, res) => {
    const{ id } = req.params;
    await pool.query('INSERT IGNORE INTO listens (song_id, listened_on) VALUES (?, CURDATE())',
        [id]
    );
    res.redirect(`/songs/${id}`);
});

app.post('/songs/:id/delete', async (req, res) => {
    const { id } = req.params;
    await pool.query('DELETE FROM songs WHERE id = ?', [id]);
    res.redirect('/songs');
});

app.listen(PORT, () => {
    console.log(`http://localhost:${PORT} is running`);
});
