import { BadRequestException } from "@nestjs/common";
import { MediaType } from "@prisma/client";
import type { Response } from "express";
import type { AuthenticatedUser } from "../../modules/auth/authenticated-user.interface";
import type { CollectionService } from "../../modules/collection/collection.service";
import { ItemController } from "./item.controller";

const user: AuthenticatedUser = { userId: "user-7", username: "sam", isAdmin: false };

const createDetail = () => ({
  id: "item-1",
  type: MediaType.MOVIE,
  title: "Arrival",
  sortTitle: "arrival",
  isSkeleton: false,
  createdByUserId: null,
  parentId: null,
  seasonNumber: null,
  episodeNumber: null,
  description: "Great sci-fi",
  imageUrl: null,
  imageSourceUrl: null,
  year: 2016,
  duration: null,
  createdAt: new Date("2026-08-01T00:00:00Z"),
  updatedAt: new Date("2026-08-02T00:00:00Z"),
  externalAliases: [
    {
      id: "alias-1",
      mediaItemId: "item-1",
      providerNamespace: "tmdb",
      externalId: "157336",
      createdAt: new Date("2026-08-01T00:00:00Z"),
    },
  ],
  mediaTags: [
    {
      tagId: "tag-1",
      source: "MANUAL",
      providerNamespace: "",
      tag: {
        id: "tag-1",
        userId: "user-7",
        normalizedKey: "sci-fi",
        displayName: "Sci-Fi",
        createdAt: new Date("2026-08-01T00:00:00Z"),
        updatedAt: new Date("2026-08-01T00:00:00Z"),
      },
    },
  ],
  logEntries: [
    {
      id: "log-1",
      userId: "user-7",
      mediaItemId: "item-1",
      loggedAt: new Date("2026-09-01T12:00:00Z"),
      duration: 120,
      description: null,
      platform: null,
      playerCount: null,
      won: null,
      source: "MANUAL",
      createdAt: new Date("2026-09-01T12:00:00Z"),
    },
  ],
  episodes: [],
});

describe("ItemController", () => {
  let findDetail: jest.Mock;
  let resolveItemId: jest.Mock;
  let findMergeCandidates: jest.Mock;
  let mergeItemsForUser: jest.Mock;
  let bulkEditItem: jest.Mock;
  let removeItemForUser: jest.Mock;
  let controller: ItemController;
  let response: { render: jest.Mock; status: jest.Mock; send: jest.Mock; redirect: jest.Mock };

  beforeEach(() => {
    findDetail = jest.fn().mockResolvedValue(createDetail());
    resolveItemId = jest.fn().mockResolvedValue("item-1");
    findMergeCandidates = jest.fn().mockResolvedValue([]);
    mergeItemsForUser = jest.fn().mockResolvedValue({ targetItemId: "item-2" });
    bulkEditItem = jest.fn().mockResolvedValue({ itemId: "item-1", stillAccessible: true });
    removeItemForUser = jest.fn().mockResolvedValue({ removed: true, itemTitle: "Arrival" });
    controller = new ItemController({
      findDetail,
      resolveItemId,
      findMergeCandidates,
      mergeItemsForUser,
      bulkEditItem,
      removeItemForUser,
    } as unknown as CollectionService);
    response = {
      render: jest.fn(),
      status: jest.fn().mockReturnThis(),
      send: jest.fn(),
      redirect: jest.fn(),
    };
  });

  it("renders a canonical item detail page", async () => {
    await controller.detail(
      "item-1",
      "Item changes saved",
      undefined,
      user,
      response as unknown as Response,
    );

    expect(findDetail).toHaveBeenCalledWith("user-7", "item-1");
    expect(response.render).toHaveBeenCalledWith(
      "collection/movie",
      expect.objectContaining({
        title: "Arrival",
        editUrl: "/items/item-1/edit",
        success: "Item changes saved",
      }),
    );
  });

  it("loads the edit screen with item data and cancel navigation", async () => {
    await controller.edit("item-1", user, response as unknown as Response);

    expect(response.render).toHaveBeenCalledWith(
      "items/edit",
      expect.objectContaining({
        cancelUrl: "/items/item-1",
        titleValue: "Arrival",
        hasHistoryRows: true,
      }),
    );
  });

  it("redirects a retired item URL to its surviving item", async () => {
    resolveItemId.mockResolvedValueOnce("item-2");

    await controller.detail(
      "retired-item",
      undefined,
      undefined,
      user,
      response as unknown as Response,
    );

    expect(response.redirect).toHaveBeenCalledWith("/items/item-2");
    expect(findDetail).not.toHaveBeenCalled();
  });

  it("confirms a merge using only source-selected metadata fields", async () => {
    const target = { ...createDetail(), id: "item-2", title: "Moonquest" };
    findDetail.mockResolvedValueOnce(target);
    resolveItemId.mockResolvedValueOnce("item-1");

    await controller.confirmMerge(
      "item-1",
      user,
      {
        targetId: "item-2",
        confirmTitle: "Moonquest",
        fieldSelection_title: "source:title",
        fieldSelection_description: "target:description",
        fieldSelection_year: "target:year",
        fieldSelection_duration: "target:duration",
        fieldSelection_artwork: "source:artwork",
        fieldSelection_isSkeleton: "target:isSkeleton",
      },
      response as unknown as Response,
    );

    expect(mergeItemsForUser).toHaveBeenCalledWith("user-7", {
      sourceId: "item-1",
      targetId: "item-2",
      sourceFields: ["title", "artwork"],
    });
    expect(response.redirect).toHaveBeenCalledWith("/items/item-2?success=Items%20merged");
  });

  it("saves metadata, selected removals, and aliases in one bulk call", async () => {
    await controller.save(
      "item-1",
      user,
      {
        title: "Arrival (2016)",
        description: "Updated",
        addTags: "sci-fi, first contact",
        removeTagIds: ["tag-1"],
        removeLogEntryIds: ["log-1", "log-2"],
        aliasRowKey: ["alias-1", "new-0"],
        aliasId: ["alias-1", ""],
        aliasProviderNamespace: ["tmdb", "imdb"],
        aliasExternalId: ["157336", "tt2543164"],
        aliasRemove: ["new-0"],
        mainGenre: " Sci-Fi ",
      },
      response as unknown as Response,
    );

    expect(bulkEditItem).toHaveBeenCalledWith("user-7", "item-1", {
      title: "Arrival (2016)",
      description: "Updated",
      addTags: ["sci-fi", "first contact"],
      removeTagIds: ["tag-1"],
      removeLogEntryIds: ["log-1", "log-2"],
      aliases: [
        {
          id: "alias-1",
          providerNamespace: "tmdb",
          externalId: "157336",
          remove: false,
        },
        {
          id: undefined,
          providerNamespace: "imdb",
          externalId: "tt2543164",
          remove: true,
        },
      ],
      mainGenre: "Sci-Fi",
    });
    expect(response.redirect).toHaveBeenCalledWith(
      "/items/item-1?success=Item%20changes%20saved",
    );
  });

  it("re-renders edit view with preserved state after validation failure", async () => {
    bulkEditItem.mockRejectedValue(new BadRequestException("Title is required"));

    await controller.save(
      "item-1",
      user,
      {
        title: "",
        description: "",
        removeLogEntryIds: "log-1",
        aliasRowKey: ["alias-1"],
        aliasId: ["alias-1"],
        aliasProviderNamespace: ["tmdb"],
        aliasExternalId: ["157336"],
      },
      response as unknown as Response,
    );

    expect(response.status).toHaveBeenCalledWith(400);
    expect(response.render).toHaveBeenCalledWith(
      "items/edit",
      expect.objectContaining({
        error: "Title is required",
        titleValue: "",
        selectedHistoryCount: 1,
      }),
    );
  });

  it("redirects to collection when save removes the user's last access to the item", async () => {
    bulkEditItem.mockResolvedValueOnce({ itemId: "item-1", stillAccessible: false });

    await controller.save(
      "item-1",
      user,
      {
        title: "Arrival",
        description: "",
        addTags: "",
      },
      response as unknown as Response,
    );

    expect(response.redirect).toHaveBeenCalledWith(
      "/collection?success=Item%20changes%20saved",
    );
  });

  it("removes the item and redirects to collection with a success message", async () => {
    await controller.remove(
      "item-1",
      user,
      { confirmTitle: "Arrival" },
      response as unknown as Response,
    );

    expect(removeItemForUser).toHaveBeenCalledWith("user-7", "item-1", "Arrival");
    expect(response.redirect).toHaveBeenCalledWith(
      "/collection?successCode=ITEM_REMOVED",
    );
  });

  it("redirects to collection with an error when item removal fails", async () => {
    removeItemForUser.mockResolvedValueOnce({ removed: false });

    await controller.remove(
      "item-1",
      user,
      { confirmTitle: "Wrong" },
      response as unknown as Response,
    );

    expect(response.redirect).toHaveBeenCalledWith(
      "/collection?errorCode=ITEM_REMOVE_FAILED",
    );
  });
});
