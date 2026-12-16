const TMDB_BASE_URL = "https://api.themoviedb.org/3";

export async function getTopRatedMovies(page = 1) {
  const response = await fetch(
    `${TMDB_BASE_URL}/movie/top_rated?page=${page}`,
    {
      headers: {
        Authorization: `Bearer ${process.env.TMDB_READ_ACCESS_TOKEN}`,
        accept: "application/json",
      },
    }
  );

  if (!response.ok) {
    throw new Error("Failed to fetch top-rated movies");
  }

  return response.json();
}