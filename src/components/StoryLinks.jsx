import AuthorAvatar, { authorName } from './AuthorAvatar.jsx';
import PostImage from './PostImage.jsx';
import { openHere, storyTitle } from '../lib/story-text.js';
import '../styles/components/story-links.css';

// A short list of stories: a small photo, the title, who told it and in which language.
export function StoryLinks({ stories, onOpen }) {
  return <ul className="story-links">{stories.map(story => <li key={story.id}><a href={`/stories/${encodeURIComponent(story.id)}`} onClick={openHere(() => onOpen(story))}>
    {story.images?.[0]?.url ? <PostImage className="story-link-thumb" image={story.images[0]} story={story} variant="thumbnail" sizes="72px"/> : <AuthorAvatar story={story}/>}
    <span><b dir="auto">{storyTitle(story)}</b><small><bdi>{authorName(story)}</bdi>{story.originalLanguage && ` · ${story.originalLanguage}`}{story.region && ` · ${story.region}`}</small></span>
  </a></li>)}</ul>;
}
