import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import { SaveRecipeDto } from './dto/save-recipe.dto.js';
import { calculateStockStatus } from '../ingredients/stock-calculation.helper.js';

export interface RecipeLineResponse {
  ingredientId: string;
  ingredientName: string;
  quantity: number;
}

export interface RecipeResponse {
  foodId: string;
  foodName: string;
  branchId: string;
  lines: RecipeLineResponse[];
}

export interface IngredientRequirement {
  ingredientId: string;
  ingredientName: string;
  quantity: number;
  unit: string;
  branchId: string;
}

@Injectable()
export class RecipesService {
  constructor(private readonly prisma: PrismaService) {}

  async saveRecipe(
    foodId: string,
    dto: SaveRecipeDto,
  ): Promise<RecipeResponse> {
    const branchId = dto.branchId ?? 'default';

    if (dto.lines.length > 0) {
      const ingredientIds = dto.lines.map((line) => line.ingredientId);
      const found = await this.prisma.ingredient.count({
        where: { id: { in: ingredientIds }, branchId },
      });
      if (found !== dto.lines.length) {
        throw new NotFoundException('One or more ingredients were not found for this branch');
      }
    }

    const lines = await this.prisma.$transaction(async (tx) => {
      await tx.recipeLine.deleteMany({ where: { foodId, branchId } });

      if (dto.lines.length > 0) {
        await tx.recipeLine.createMany({
          data: dto.lines.map((line) => ({
            foodId,
            foodName: dto.foodName,
            ingredientId: line.ingredientId,
            quantity: new Prisma.Decimal(line.quantity),
            branchId,
          })),
        });
      }

      return tx.recipeLine.findMany({
        where: { foodId, branchId },
        include: { ingredient: true },
      });
    });

    return {
      foodId,
      foodName: dto.foodName,
      branchId,
      lines: lines.map((line) => ({
        ingredientId: line.ingredientId,
        ingredientName: line.ingredient.name,
        quantity: line.quantity.toNumber(),
      })),
    };
  }

  async getRecipe(
    foodId: string,
    branchId: string,
  ): Promise<RecipeResponse | null> {
    const lines = await this.prisma.recipeLine.findMany({
      where: { foodId, branchId },
      include: { ingredient: true },
    });

    if (lines.length === 0) return null;

    const foodName = lines[0].foodName;
    return {
      foodId,
      foodName,
      branchId,
      lines: lines.map((line) => ({
        ingredientId: line.ingredientId,
        ingredientName: line.ingredient.name,
        quantity: line.quantity.toNumber(),
      })),
    };
  }

  async findAll(branchId?: string): Promise<RecipeResponse[]> {
    const where = branchId ? { branchId } : {};
    const lines = await this.prisma.recipeLine.findMany({
      where,
      include: { ingredient: true },
      orderBy: [{ foodId: 'asc' }, { ingredientId: 'asc' }],
    });

    const grouped = new Map<string, { foodId: string; foodName: string; branchId: string; lines: RecipeLineResponse[] }>();
    for (const line of lines) {
      if (!grouped.has(line.foodId)) {
        grouped.set(line.foodId, {
          foodId: line.foodId,
          foodName: line.foodName,
          branchId: line.branchId,
          lines: [],
        });
      }
      grouped.get(line.foodId)!.lines.push({
        ingredientId: line.ingredientId,
        ingredientName: line.ingredient.name,
        quantity: line.quantity.toNumber(),
      });
    }

    return Array.from(grouped.values());
  }

  async deleteRecipeLine(
    foodId: string,
    ingredientId: string,
    branchId: string,
  ): Promise<void> {
    const result = await this.prisma.recipeLine.delete({
      where: {
        foodId_ingredientId_branchId: {
          foodId,
          ingredientId,
          branchId,
        },
      },
    });
    if (!result) throw new NotFoundException('Recipe line not found');
  }

  async calculateRequirements(
    foodId: string,
    quantity: number,
    branchId: string,
  ): Promise<IngredientRequirement[]> {
    const recipe = await this.getRecipe(foodId, branchId);
    if (!recipe) {
      throw new NotFoundException(`No recipe found for food ${foodId} at branch ${branchId}`);
    }

    return recipe.lines.map((line) => ({
      ingredientId: line.ingredientId,
      ingredientName: line.ingredientName,
      quantity: line.quantity * quantity,
      unit: '', // Will be filled by caller
      branchId,
    }));
  }

  async calculateOrderRequirements(
    items: Array<{ foodId: string; quantity: number }>,
    branchId: string,
  ): Promise<{ ingredientId: string; ingredientName: string; totalQuantity: number; unit: string; branchId: string }[]> {
    const ingredientMap = new Map<string, {
      ingredientId: string;
      ingredientName: string;
      totalQuantity: number;
      unit: string;
      branchId: string;
    }>();

    for (const item of items) {
      try {
        const requirements = await this.calculateRequirements(item.foodId, item.quantity, branchId);
        for (const req of requirements) {
          const existing = ingredientMap.get(req.ingredientId);
          if (existing) {
            existing.totalQuantity += req.totalQuantity;
          } else {
            const ingredient = await this.prisma.ingredient.findUnique({
              where: { id: req.ingredientId },
            });
            ingredientMap.set(req.ingredientId, {
              ingredientId: req.ingredientId,
              ingredientName: req.ingredientName,
              totalQuantity: req.quantity,
              unit: ingredient?.unit ?? '',
              branchId,
            });
          }
        }
      } catch {
        // Skip foods without recipes
      }
    }

    return Array.from(ingredientMap.values());
  }
}
﻿
