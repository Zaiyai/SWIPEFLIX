import { getTrendingMoviesDeck } from "@/lib/tmdb";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const limit = Number(searchParams.get("limit") || 20);
  const movies = await getTrendingMoviesDeck(limit);
  return Response.json({ results: movies });
}
