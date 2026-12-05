import { TagLinkSource } from "@prisma/client";
import type { PrismaService } from "../../../infrastructure/database/prisma.service";
import { MediaTagsOperations } from "./media-tags.operations";

describe("MediaTagsOperations", () => {
  it("flags provider links that are genres and stores genres missing from tags", async () => {
    const createMany = jest.fn();
    const transaction = {
      mediaItemTag: { deleteMany: jest.fn(), createMany },
      tag: {
        findMany: jest.fn().mockResolvedValue([{ id: "tag-fantasy", normalizedKey: "fantasy" }]),
        create: jest.fn(({ data }: { data: { normalizedKey: string } }) =>
          Promise.resolve({ id: `tag-${data.normalizedKey}`, ...data })),
      },
    };
    const prisma = {
      $transaction: (callback: (tx: typeof transaction) => Promise<void>) => callback(transaction),
    } as unknown as PrismaService;

    await new MediaTagsOperations(prisma).replaceProviderTagsForItem(
      "item-1",
      "user-1",
      "tmdb",
      ["fantasy", "based on novel or book"],
      ["Fantasy", "Drama"],
    );

    expect(createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({ tagId: "tag-fantasy", source: TagLinkSource.PROVIDER, isGenre: true, genreRank: 0 }),
        expect.objectContaining({ tagId: "tag-based on novel or book", isGenre: false, genreRank: null }),
        expect.objectContaining({ tagId: "tag-drama", isGenre: true, genreRank: 1 }),
      ],
    });
  });
});
