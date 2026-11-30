import React from "react";
import type { Metadata } from "next";
import { getMotorcycleModelsAction } from "@/lib/motomatcher/actions";
import { getProductsAction } from "@/lib/admin/product-actions";
import { MotoMatcherContainer } from "./admin-motomatcher-client";

export const metadata: Metadata = {
  title: "MotoMatcher Search | SWIFT Admin",
  description: "Cross-brand motorcycle parts compatibility verification and catalog matching engine.",
};

export default async function AdminMotoMatcherPage() {
  const [models, products] = await Promise.all([
    getMotorcycleModelsAction(),
    getProductsAction(),
  ]);

  return (
    <MotoMatcherContainer
      initialModels={models}
      initialProducts={products}
    />
  );
}
