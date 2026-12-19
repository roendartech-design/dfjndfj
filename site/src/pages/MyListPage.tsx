import { Bookmark } from "lucide-react";
import { Link } from "react-router-dom";
import { useLibrary } from "../app/LibraryProvider";
import { useToast } from "../app/ToastProvider";
import { MediaCard } from "../components/MediaCard";
import { EmptyState } from "../components/States";

export function MyListPage() {
  const { library, toggleMyList } = useLibrary();
  const { push } = useToast();

  return (
    <div className="page-pad my-list-page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">Saved on this profile</p>
          <h1>My List</h1>
          <p className="muted">
            {library.myList.length
              ? `${library.myList.length} title${library.myList.length === 1 ? "" : "s"} waiting for you.`
              : "Everything you save lands here."}
          </p>
        </div>
      </header>

      {library.myList.length === 0 ? (
        <EmptyState
          icon={<Bookmark size={26} />}
          title="Your list is empty"
          message="Tap the + on any poster, or use My List on a title page, to save it here."
          action={
            <Link to="/movies" className="btn btn-primary">
              Browse movies
            </Link>
          }
        />
      ) : (
        <div className="poster-grid">
          {library.myList.map((item) => (
            <MediaCard
              key={`${item.type}-${item.id}`}
              item={item}
              onRemove={() => {
                toggleMyList(item);
                push(`Removed “${item.title}” from My List`);
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
