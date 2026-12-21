import { Polar } from "@polar-sh/sdk";

export const polarClient = new Polar({
    accessToken: process.env.POLAR_ACCESS_TOKEN,
    server: "production",
});

function isResourceNotFoundError(error: unknown): boolean {
    if (!error || typeof error !== "object") return false;
    const err = error as { statusCode?: number; error?: string; message?: string; body?: string };
    return (
        err.statusCode === 404 ||
        err.error === "ResourceNotFound" ||
        (typeof err.message === "string" && err.message.includes("ResourceNotFound")) ||
        (typeof err.body === "string" && err.body.includes("ResourceNotFound"))
    );
}

/**
 * Fetch a Polar customer's state by externalId, automatically creating the customer
 * in Polar if they signed up before switching from sandbox to production.
 */
export async function getOrCreatePolarCustomerState(user: {
    id: string;
    email: string;
    name?: string | null;
}) {
    try {
        return await polarClient.customers.getStateExternal({
            externalId: user.id,
        });
    } catch (error) {
        if (!isResourceNotFoundError(error)) {
            throw error;
        }
        try {
            await polarClient.customers.create({
                externalId: user.id,
                email: user.email,
                name: user.name ?? null,
            });
            return await polarClient.customers.getStateExternal({
                externalId: user.id,
            });
        } catch (createError) {
            // If a customer with this email already exists in Polar (e.g. from an earlier
            // signup whose DB user was deleted), fall back to fetching state by Polar ID.
            const existing = await polarClient.customers.list({
                email: user.email,
                limit: 1,
            });
            const customer = existing.result.items[0];
            if (!customer) {
                throw createError;
            }
            return await polarClient.customers.getState({ id: customer.id });
        }
    }
}