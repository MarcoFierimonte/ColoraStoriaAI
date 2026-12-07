import type { SocialPostStatus } from '../../../../../shared/types/index.ts';
import type {
  SocialPostAssetId,
  SocialPostStore,
  StoredSocialPostAsset,
  StoredSocialPostRecord,
} from '../socialPosts.interface.ts';

function clonePost(post: StoredSocialPostRecord): StoredSocialPostRecord {
  return {
    ...post,
    keywords: [...post.keywords],
  };
}

export class InMemorySocialPostStore implements SocialPostStore {
  private readonly posts = new Map<string, StoredSocialPostRecord>();
  private readonly assets = new Map<
    string,
    Map<SocialPostAssetId, StoredSocialPostAsset>
  >();

  async listPosts(status?: SocialPostStatus): Promise<StoredSocialPostRecord[]> {
    return Array.from(this.posts.values())
      .filter((post) => (status ? post.status === status : true))
      .map(clonePost)
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  }

  async getPost(postId: string): Promise<StoredSocialPostRecord | null> {
    const found = this.posts.get(postId);
    return found ? clonePost(found) : null;
  }

  async savePost(post: StoredSocialPostRecord): Promise<void> {
    this.posts.set(post.id, clonePost(post));
  }

  async deletePost(postId: string): Promise<boolean> {
    const existed = this.posts.delete(postId);
    this.assets.delete(postId);
    return existed;
  }

  async saveAsset(postId: string, asset: StoredSocialPostAsset): Promise<void> {
    let postAssets = this.assets.get(postId);
    if (!postAssets) {
      postAssets = new Map<SocialPostAssetId, StoredSocialPostAsset>();
      this.assets.set(postId, postAssets);
    }
    postAssets.set(asset.assetId, { ...asset });
  }

  async getAsset(
    postId: string,
    assetId: SocialPostAssetId
  ): Promise<StoredSocialPostAsset | null> {
    const found = this.assets.get(postId)?.get(assetId);
    return found ? { ...found } : null;
  }
}
