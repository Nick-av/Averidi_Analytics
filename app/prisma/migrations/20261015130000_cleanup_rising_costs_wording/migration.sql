UPDATE "Article"
SET
    "content" = REPLACE(
        REPLACE(
            REPLACE(
                "content",
                'Consider this simple example. The figures are illustrative:',
                'Consider this simple example:'
            ),
            'Here is the full picture using illustrative figures:',
            'Here is the full picture:'
        ),
        'Consider a simple channel example. These figures are illustrative:',
        'Consider a simple channel example:'
    ),
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "slug" = 'rising-costs-customer-spending-small-business';
