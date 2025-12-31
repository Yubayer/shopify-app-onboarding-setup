import { useActionData, useLoaderData, useSubmit, redirect } from "react-router";
import { authenticate } from "../shopify.server";
import { useEffect, useState } from "react";
import JSON5 from "json5";
import prisma from "../db.server";


export const loader = async ({ request }) => {
    const { admin, session } = await authenticate.admin(request);
    const response = await admin.graphql(
        `#graphql
            query {
                themes(first: 25) {
                    nodes {
                        name
                        id
                        role
                        files(filenames: "config/settings_data.json", first: 10) {
                            nodes{
                                body {
                                    ... on OnlineStoreThemeFileBodyText {
                                        content
                                    }
                                }
                                filename
                                size
                            }
                        }
                    }
                }
            }`,
    );
    const json = await response.json();
    const themes = json.data?.themes?.nodes || null;

    return {
        themes: themes,
        session: session
    }
}

export const action = async ({ request }) => {
    const { session } = await authenticate.admin(request);
    const url = new URL(request.url);

    await prisma.setting.update({
        where: { shop: session.shop },
        data: {
            onBoard: false
        }
    })


    throw redirect(`/app/dashboard?${url.searchParams.toString()}`);

    return null;
}

export default function OnboardingPage() {
    const loaderData = useLoaderData();
    const actionData = useActionData()
    const submit = useSubmit()

    const [themes, setThemes] = useState([])
    const [theme, setTheme] = useState(null)
    const [step, setStep] = useState(1)
    const [url, setUrl] = useState(null)
    const [loadingBtn, setLoadingBtn] = useState(false)
    const [loadingFinishBtn, setLoadingFinishBtn] = useState(false)

    function parseShopifyTheme(input) {
        if (!input) return null;

        if (typeof input === "object") return input;
        if (typeof input !== "string") return null;

        try {
            return JSON5.parse(input);
        } catch (error) {
            console.error("Failed to parse Shopify theme file");
            throw error;
        }
    }

    useEffect(() => {
        if (!loaderData?.themes) return;
        let _theme = null;
        let _themes = loaderData?.themes?.map(({ id, name, role, files }) => {
            // if (role === "DEVELOPMENT") return;
            const content = files?.nodes?.map(n => {
                let parseContent = parseShopifyTheme(n?.body?.content);
                if (n.filename === "config/settings_data.json") {
                    return parseContent;
                }
            }).filter(Boolean);

            if (role === "MAIN") {
                _theme = {
                    id, name, role, content
                }
            }

            return {
                id, name, role, content
            }
        }).filter(Boolean)

        setTheme(_theme)
        setThemes(_themes)
    }, [loaderData]);


    useEffect(() => {
        if (!theme) return;
        let shop = loaderData?.session?.shop?.replace(".myshopify.com", "")
        let selectedTheme = { ...theme };
        let assetBocks = selectedTheme?.content[0]?.current?.blocks
        if (!assetBocks) return;
        let appId = null;
        let appHandle = null;

        Object.entries(assetBocks)?.map(([id, block]) => {
            if (block.type.includes("apps/shield-insurance/blocks")) {
                block.disabled = false

                let typeText = block.type?.split("blocks/")[1]
                let splitType = typeText?.split("/")

                appId = splitType[1];
                appHandle = splitType[0]
            }
        });

        let _url = `https://admin.shopify.com/store/${shop}/themes/${theme.id?.replace("gid://shopify/OnlineStoreTheme/", "")}/editor?context=apps&activateAppId=${appId}%2F${appHandle}`;
        setUrl(_url)

        console.log("selectedTheme", selectedTheme?.content[0]?.current?.blocks)
        console.log("url", _url)
    }, [theme])


    const handleStep = () => {
        setLoadingBtn(true)
        if (typeof window !== "undefined") {
            setTimeout(() => {
                setLoadingBtn(false)
                setStep(2)
                window.open(url, "_blank");
            }, 1500)
        }
    }

    const handleFinishSetup = () => {
        setLoadingFinishBtn(true)
        submit({ setup: 'finish' }, { method: 'POST' })
    }

    return <s-page heading="Onboarding">
        <s-banner heading="Enable Shield Insurance App in Your Store (Quick Setup Guide)" tone="info">
            <s-ordered-list>
                <s-list-item>
                    First, select the theme where you want to enable the <strong>SHIELD INSURANCE APP</strong>.
                </s-list-item>

                <s-list-item>
                    Click the <strong>Enable App Embed</strong> button.
                </s-list-item>

                <s-list-item>
                    A new tab will open with the App Embed settings page.
                </s-list-item>

                <s-list-item>
                    On the top-left corner of the page, locate the <strong>Shield Insurance App Embed</strong> toggle switch.
                </s-list-item>

                <s-list-item>
                    Enable the toggle, then click the <strong>Save</strong> button in the top-right corner.
                </s-list-item>

                <s-list-item>
                    After saving, return to the previous <strong>App Dashboard (Onboarding Page)</strong>.
                </s-list-item>

                <s-list-item>
                    Click the <strong>Finish & Enable App</strong> button.
                </s-list-item>

                <s-list-item>
                    You will then be redirected to the <strong>App Dashboard</strong>.
                </s-list-item>
            </s-ordered-list>

        </s-banner>
        <s-section>
            <s-heading>Select your theme and enable app embed option</s-heading>
            <s-grid gridTemplateColumns="1fr auto" gap="base" alignContent="center">
                <s-select labelAccessibilityVisibility="exclusive" value={theme?.id} disabled={step === 2} label="Select Theme" onChange={(event) => {
                    const currentTheme = themes?.find(t => t?.id === event.currentTarget.value)
                    setTheme(currentTheme)
                }}>
                    {themes?.map((t, index) => {
                        return <s-option
                            key={index}
                            disabled={t?.role === "DEVELOPMENT" ? true : false}
                            value={t.id}>
                            {t.name} {' '}
                            ({t.role?.toLowerCase()})
                        </s-option>
                    })}
                </s-select>
                <s-button disabled={step === 2} loading={loadingBtn} onClick={() => handleStep()}>Enable App Embed Option And Click Save Button</s-button>
            </s-grid>
            <s-box paddingBlock="large" />

            <s-box paddingBlockEnd="small-300">
                <s-text tone="info">After enabled app embed option and then finis setup</s-text>
            </s-box>
            <s-button onClick={handleFinishSetup} disabled={step === 1} loading={loadingFinishBtn} variant="primary">Finish Setup & Enable App</s-button>
        </s-section>
    </s-page>
}
