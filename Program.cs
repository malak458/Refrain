using Microsoft.Data.Sqlite;
using System.Text.Json;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddHttpClient();
var app = builder.Build();

app.UseDefaultFiles();
app.UseStaticFiles();

const string cs = "Data Source=refrain.db";

// ---------- Base de données locale (SQLite, fichier refrain.db) ----------
Run(@"CREATE TABLE IF NOT EXISTS songs(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        artist TEXT,
        cover TEXT,
        artistImage TEXT,
        preview TEXT);
      CREATE TABLE IF NOT EXISTS words(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        songId INTEGER NOT NULL REFERENCES songs(id),
        word TEXT NOT NULL,
        meaning TEXT NOT NULL);");

// Mise à jour d'une ancienne base : colonnes de prononciation
foreach (var col in new[] { "phonetic", "audio" })
    if (!Query("PRAGMA table_info(words)").Any(r => (string?)r["name"] == col))
        Run($"ALTER TABLE words ADD COLUMN {col} TEXT");

// ---------- Chansons ----------
app.MapGet("/api/songs", () => Query(
    @"SELECT s.*, (SELECT COUNT(*) FROM words w WHERE w.songId = s.id) AS wordCount
      FROM songs s ORDER BY s.id DESC"));

app.MapPost("/api/songs", (SongIn s) =>
{
    if (string.IsNullOrWhiteSpace(s.Title)) return Results.BadRequest("Le titre est obligatoire.");
    var id = Run("INSERT INTO songs(title, artist, cover, artistImage, preview) VALUES(@t,@a,@c,@i,@p)",
        ("@t", s.Title.Trim()), ("@a", s.Artist), ("@c", s.Cover), ("@i", s.ArtistImage), ("@p", s.Preview));
    return Results.Ok(new { id });
});

app.MapDelete("/api/songs/{id:long}", (long id) =>
{
    Run("DELETE FROM words WHERE songId=@id", ("@id", id));
    Run("DELETE FROM songs WHERE id=@id", ("@id", id));
    return Results.NoContent();
});

// ---------- Mots ----------
app.MapGet("/api/words", (long? songId, int? limit) => Query(
    @"SELECT w.id, w.word, w.meaning, w.phonetic, w.audio, w.songId, s.title AS song, s.artist
      FROM words w JOIN songs s ON s.id = w.songId
      WHERE (@sid IS NULL OR w.songId = @sid)
      ORDER BY w.id DESC LIMIT @lim",
    ("@sid", songId), ("@lim", limit ?? 50)));

app.MapPost("/api/words", async (WordIn w, IHttpClientFactory f) =>
{
    if (string.IsNullOrWhiteSpace(w.Word) || string.IsNullOrWhiteSpace(w.Meaning))
        return Results.BadRequest("Le mot et sa signification sont obligatoires.");
    // Prononciation anglaise (API gratuite) : si elle échoue, le mot est quand même enregistré
    var (phonetic, audio) = await Pronounce(w.Word, f);
    var id = Run("INSERT INTO words(songId, word, meaning, phonetic, audio) VALUES(@s,@w,@m,@p,@a)",
        ("@s", w.SongId), ("@w", w.Word.Trim()), ("@m", w.Meaning.Trim()), ("@p", phonetic), ("@a", audio));
    return Results.Ok(new { id });
});

// Prononciation d'un mot déjà enregistré (complète les anciens mots au premier clic)
app.MapGet("/api/words/{id:long}/pronunciation", async (long id, IHttpClientFactory f) =>
{
    var rows = Query("SELECT word, phonetic, audio FROM words WHERE id=@id", ("@id", id));
    if (rows.Count == 0) return Results.NotFound();
    var phonetic = rows[0]["phonetic"] as string;
    var audio = rows[0]["audio"] as string;
    if (string.IsNullOrEmpty(audio))
    {
        var r = await Pronounce((string)rows[0]["word"]!, f);
        phonetic = r.phonetic ?? phonetic;
        audio = r.audio;
        if (phonetic != null || audio != null)
            Run("UPDATE words SET phonetic=@p, audio=@a WHERE id=@id", ("@p", phonetic), ("@a", audio), ("@id", id));
    }
    return Results.Ok(new { phonetic, audio });
});

app.MapDelete("/api/words/{id:long}", (long id) =>
{
    Run("DELETE FROM words WHERE id=@id", ("@id", id));
    return Results.NoContent();
});

// ---------- Recherche gratuite de la chanson (API Deezer, sans clé) ----------
// Renvoie le titre exact, l'artiste, sa photo, la pochette et un extrait audio de 30 s.
app.MapGet("/api/lookup", async (string q, IHttpClientFactory factory) =>
{
    try
    {
        var url = $"https://api.deezer.com/search?q={Uri.EscapeDataString(q)}&limit=1";
        var json = await factory.CreateClient().GetStringAsync(url);
        using var doc = JsonDocument.Parse(json);
        var data = doc.RootElement.GetProperty("data");
        if (data.GetArrayLength() == 0) return Results.NotFound();
        var t = data[0];
        return Results.Ok(new
        {
            title = t.GetProperty("title").GetString(),
            artist = t.GetProperty("artist").GetProperty("name").GetString(),
            artistImage = t.GetProperty("artist").GetProperty("picture_xl").GetString(),
            cover = t.GetProperty("album").GetProperty("cover_xl").GetString(),
            preview = t.GetProperty("preview").GetString()
        });
    }
    catch { return Results.StatusCode(502); }
});

app.Run();

// ---------- Prononciation : API Free Dictionary (gratuite, sans clé) ----------
async Task<(string? phonetic, string? audio)> Pronounce(string word, IHttpClientFactory f)
{
    try
    {
        var http = f.CreateClient();
        http.Timeout = TimeSpan.FromSeconds(5);
        var url = "https://api.dictionaryapi.dev/api/v2/entries/en/" + Uri.EscapeDataString(word.Trim().ToLowerInvariant());
        using var doc = JsonDocument.Parse(await http.GetStringAsync(url));
        string? phonetic = null, audio = null;
        foreach (var entry in doc.RootElement.EnumerateArray())
        {
            if (phonetic == null && entry.TryGetProperty("phonetic", out var p) && !string.IsNullOrWhiteSpace(p.GetString()))
                phonetic = p.GetString();
            if (!entry.TryGetProperty("phonetics", out var list)) continue;
            foreach (var x in list.EnumerateArray())
            {
                if (phonetic == null && x.TryGetProperty("text", out var t) && !string.IsNullOrWhiteSpace(t.GetString()))
                    phonetic = t.GetString();
                if (x.TryGetProperty("audio", out var a) && !string.IsNullOrWhiteSpace(a.GetString()))
                {
                    var u = a.GetString()!;
                    if (u.StartsWith("//")) u = "https:" + u;
                    if (audio == null || u.Contains("-us")) audio = u;   // on préfère l'accent américain
                }
            }
        }
        return (phonetic, audio);
    }
    catch { return (null, null); }
}

// ---------- Fonctions utilitaires SQLite ----------
List<Dictionary<string, object?>> Query(string sql, params (string, object?)[] ps)
{
    using var c = new SqliteConnection(cs); c.Open();
    using var cmd = c.CreateCommand(); cmd.CommandText = sql;
    foreach (var (n, v) in ps) cmd.Parameters.AddWithValue(n, v ?? DBNull.Value);
    using var r = cmd.ExecuteReader();
    var rows = new List<Dictionary<string, object?>>();
    while (r.Read())
    {
        var d = new Dictionary<string, object?>();
        for (int i = 0; i < r.FieldCount; i++) d[r.GetName(i)] = r.IsDBNull(i) ? null : r.GetValue(i);
        rows.Add(d);
    }
    return rows;
}

long Run(string sql, params (string, object?)[] ps)
{
    using var c = new SqliteConnection(cs); c.Open();
    using var cmd = c.CreateCommand(); cmd.CommandText = sql;
    foreach (var (n, v) in ps) cmd.Parameters.AddWithValue(n, v ?? DBNull.Value);
    cmd.ExecuteNonQuery();
    cmd.Parameters.Clear();
    cmd.CommandText = "SELECT last_insert_rowid()";
    return (long)cmd.ExecuteScalar()!;
}

record SongIn(string Title, string? Artist, string? Cover, string? ArtistImage, string? Preview);
record WordIn(long SongId, string Word, string Meaning);
