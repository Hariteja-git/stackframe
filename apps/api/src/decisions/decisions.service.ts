import { Injectable } from "@nestjs/common";
import type { UserProfile } from "@stackframe/database";
import type { DecisionInput, DecisionSummary } from "@stackframe/shared";
import { errors } from "../common/errors.js";
import { userSelect, userSummary } from "../common/serialize.js";
import { AccessService } from "../access/access.service.js";
import { ActivityService } from "../activity/activity.service.js";
import { LiveblocksService } from "../liveblocks/liveblocks.service.js";
import { PrismaService } from "../prisma/prisma.service.js";

const include = {
  createdBy: { select: userSelect },
  contributors: { orderBy: { createdAt: "asc" as const }, include: { user: { select: userSelect } } },
};

@Injectable()
export class DecisionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly activity: ActivityService,
    private readonly liveblocks: LiveblocksService,
  ) {}

  private async load(id: string): Promise<DecisionSummary> {
    const d = await this.prisma.client.technicalDecision.findUniqueOrThrow({ where: { id }, include });
    return {
      id: d.id,
      boardId: d.boardId,
      title: d.title,
      question: d.question,
      context: d.context,
      alternatives: d.alternatives,
      decision: d.decision,
      reasoning: d.reasoning,
      status: d.status,
      linkedNodeIds: d.linkedNodeIds,
      contributors: d.contributors.map((c) => userSummary(c.user)),
      createdBy: userSummary(d.createdBy),
      decidedAt: d.decidedAt?.toISOString() ?? null,
      createdAt: d.createdAt.toISOString(),
      updatedAt: d.updatedAt.toISOString(),
    };
  }

  async list(user: UserProfile, boardId: string): Promise<DecisionSummary[]> {
    await this.access.requireBoard(user.id, boardId, "board.view");
    const rows = await this.prisma.client.technicalDecision.findMany({
      where: { boardId },
      orderBy: { updatedAt: "desc" },
      select: { id: true },
    });
    return Promise.all(rows.map((r) => this.load(r.id)));
  }

  async create(user: UserProfile, boardId: string, input: DecisionInput): Promise<DecisionSummary> {
    const access = await this.access.requireBoard(user.id, boardId, "board.edit");
    const id = await this.prisma.client.$transaction(async (tx) => {
      const d = await tx.technicalDecision.create({
        data: {
          boardId,
          ...input,
          createdById: user.id,
          decidedAt: input.status === "ACCEPTED" ? new Date() : null,
          contributors: { create: { userId: user.id } },
        },
      });
      await this.activity.record(
        { workspaceId: access.workspace.id, actorId: user.id, boardId, type: "decision.created", meta: { title: d.title, boardName: access.board.name } },
        tx,
      );
      return d.id;
    });
    await this.liveblocks.broadcast(boardId, { type: "decisions.changed" });
    return this.load(id);
  }

  async update(user: UserProfile, decisionId: string, input: Partial<DecisionInput>): Promise<DecisionSummary> {
    const existing = await this.prisma.client.technicalDecision.findUnique({ where: { id: decisionId } });
    if (!existing) throw errors.notFound("Decision");
    const access = await this.access.requireBoard(user.id, existing.boardId, "board.edit");
    await this.prisma.client.$transaction(async (tx) => {
      const becameAccepted = input.status === "ACCEPTED" && existing.status !== "ACCEPTED";
      await tx.technicalDecision.update({
        where: { id: decisionId },
        data: { ...input, ...(becameAccepted ? { decidedAt: new Date() } : {}) },
      });
      // Everyone who edits a decision is recorded as a contributor.
      await tx.decisionContributor.upsert({
        where: { decisionId_userId: { decisionId, userId: user.id } },
        create: { decisionId, userId: user.id },
        update: {},
      });
      await this.activity.record(
        {
          workspaceId: access.workspace.id,
          actorId: user.id,
          boardId: existing.boardId,
          type: "decision.updated",
          meta: { title: input.title ?? existing.title, status: input.status ?? existing.status, boardName: access.board.name },
        },
        tx,
      );
    });
    await this.liveblocks.broadcast(existing.boardId, { type: "decisions.changed" });
    return this.load(decisionId);
  }

  async remove(user: UserProfile, decisionId: string): Promise<void> {
    const existing = await this.prisma.client.technicalDecision.findUnique({ where: { id: decisionId } });
    if (!existing) throw errors.notFound("Decision");
    await this.access.requireBoard(user.id, existing.boardId, "board.edit");
    await this.prisma.client.technicalDecision.delete({ where: { id: decisionId } });
    await this.liveblocks.broadcast(existing.boardId, { type: "decisions.changed" });
  }
}
