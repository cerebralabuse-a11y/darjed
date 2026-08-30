const { createClient } = require('@supabase/supabase-js');


// ============================================================
// SUPABASE
// ============================================================

const SUPABASE_URL =
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL;

const SUPABASE_SECRET_KEY =
    process.env.SUPABASE_SECRET_KEY;


if (!SUPABASE_URL) {
    throw new Error(
        'NEXT_PUBLIC_SUPABASE_URL is missing from Vercel environment variables.'
    );
}

if (!SUPABASE_SECRET_KEY) {
    throw new Error(
        'SUPABASE_SECRET_KEY is missing from Vercel environment variables.'
    );
}


const supabase = createClient(
    SUPABASE_URL,
    SUPABASE_SECRET_KEY,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);


// ============================================================
// HELPERS
// ============================================================

function sendJson(
    res,
    statusCode,
    payload
) {

    res.statusCode = statusCode;

    res.setHeader(
        'Content-Type',
        'application/json; charset=utf-8'
    );

    res.setHeader(
        'Cache-Control',
        'no-store'
    );

    res.end(
        JSON.stringify(payload)
    );
}


function isUuid(value) {

    return (
        typeof value === 'string' &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
            .test(value)
    );
}


function validTier(value) {

    return [
        'S',
        'A',
        'B',
        'C',
        'D',
        'F'
    ].includes(value);
}


function validIcon(value) {

    return [
        'smile',
        'aura',
        'brain',
        'heart',
        'code',
        'sparkle'
    ].includes(value);
}


async function getBody(req) {

    // Vercel may already parse JSON depending on runtime.
    if (
        req.body &&
        typeof req.body === 'object'
    ) {
        return req.body;
    }


    return new Promise(
        (resolve, reject) => {

            let body = '';


            req.on(
                'data',
                chunk => {

                    body += chunk;


                    if (
                        body.length >
                        1024 * 1024
                    ) {

                        reject(
                            new Error(
                                'Request body too large.'
                            )
                        );
                    }
                }
            );


            req.on(
                'end',
                () => {

                    if (!body) {

                        resolve({});

                        return;
                    }


                    try {

                        resolve(
                            JSON.parse(body)
                        );

                    } catch (error) {

                        reject(
                            new Error(
                                'Invalid JSON body.'
                            )
                        );
                    }
                }
            );


            req.on(
                'error',
                reject
            );
        }
    );
}


// ============================================================
// ANONYMOUS VOTER
// ============================================================

async function ensureVoter(
    voterUuid
) {

    const {
        data: existingVoter,
        error: lookupError
    } = await supabase
        .from('voters')
        .select(
            'id, voter_uuid, created_at'
        )
        .eq(
            'voter_uuid',
            voterUuid
        )
        .maybeSingle();


    if (lookupError) {
        throw lookupError;
    }


    if (existingVoter) {
        return existingVoter;
    }


    const {
        data: newVoter,
        error: insertError
    } = await supabase
        .from('voters')
        .insert(
            {
                voter_uuid:
                    voterUuid
            }
        )
        .select(
            'id, voter_uuid, created_at'
        )
        .single();


    if (insertError) {

        // Another request could have created
        // the same voter simultaneously.

        if (
            insertError.code ===
            '23505'
        ) {

            const {
                data: retryVoter,
                error: retryError
            } = await supabase
                .from('voters')
                .select(
                    'id, voter_uuid, created_at'
                )
                .eq(
                    'voter_uuid',
                    voterUuid
                )
                .single();


            if (retryError) {
                throw retryError;
            }


            return retryVoter;
        }


        throw insertError;
    }


    return newVoter;
}


// ============================================================
// VERCEL FUNCTION
// ============================================================

module.exports = async function handler(
    req,
    res
) {

    try {

        const method =
            String(
                req.method || 'GET'
            ).toUpperCase();


        const requestUrl =
            new URL(
                req.url,
                `https://${
                    req.headers.host ||
                    'localhost'
                }`
            );


        const pathname =
            requestUrl.pathname;


        console.log(
            `${method} ${pathname}`
        );


        // ====================================================
        // CORS / OPTIONS
        // ====================================================

        res.setHeader(
            'Access-Control-Allow-Origin',
            '*'
        );

        res.setHeader(
            'Access-Control-Allow-Headers',
            'Content-Type'
        );

        res.setHeader(
            'Access-Control-Allow-Methods',
            'GET,POST,OPTIONS'
        );


        if (
            method === 'OPTIONS'
        ) {

            res.statusCode = 204;
            res.end();

            return;
        }


        // ====================================================
        // HEALTH
        // ====================================================

        if (
            method === 'GET' &&
            pathname === '/api/health'
        ) {

            return sendJson(
                res,
                200,
                {
                    ok: true,

                    message:
                        'DARJED Vercel API is running.'
                }
            );
        }


        // ====================================================
        // GET ROOMS
        // ====================================================

        if (
            method === 'GET' &&
            pathname === '/api/rooms'
        ) {

            const {
                data,
                error
            } = await supabase
                .from('rooms')
                .select(
                    `
                    id,
                    name,
                    icon_type,
                    description,
                    created_at
                    `
                )
                .order(
                    'created_at',
                    {
                        ascending: true
                    }
                );


            if (error) {

                console.error(
                    'ROOMS ERROR:',
                    error
                );


                return sendJson(
                    res,
                    500,
                    {
                        error:
                            error.message,

                        code:
                            error.code,

                        details:
                            error.details,

                        hint:
                            error.hint
                    }
                );
            }


            return sendJson(
                res,
                200,
                data || []
            );
        }


        // ====================================================
        // CREATE ROOM
        // ====================================================

        if (
            method === 'POST' &&
            pathname === '/api/rooms'
        ) {

            const body =
                await getBody(req);


            const id =
                String(
                    body.id || ''
                ).trim();


            const name =
                String(
                    body.name || ''
                ).trim();


            const description =
                String(
                    body.description || ''
                ).trim();


            const iconType =
                String(
                    body.iconType ||
                    'sparkle'
                );


            if (
                !id ||
                !/^[a-zA-Z0-9_-]{2,80}$/
                    .test(id)
            ) {

                return sendJson(
                    res,
                    400,
                    {
                        error:
                            'Invalid room ID.'
                    }
                );
            }


            if (
                !name ||
                name.length > 100
            ) {

                return sendJson(
                    res,
                    400,
                    {
                        error:
                            'Invalid room name.'
                    }
                );
            }


            if (
                !validIcon(
                    iconType
                )
            ) {

                return sendJson(
                    res,
                    400,
                    {
                        error:
                            'Invalid room icon.'
                    }
                );
            }


            const {
                data,
                error
            } = await supabase
                .from('rooms')
                .insert(
                    {
                        id,

                        name,

                        icon_type:
                            iconType,

                        description:
                            description ||
                            'Custom student ranking room'
                    }
                )
                .select(
                    `
                    id,
                    name,
                    icon_type,
                    description,
                    created_at
                    `
                )
                .single();


            if (error) {

                console.error(
                    'CREATE ROOM ERROR:',
                    error
                );


                return sendJson(
                    res,
                    400,
                    {
                        error:
                            error.message,

                        code:
                            error.code,

                        details:
                            error.details,

                        hint:
                            error.hint
                    }
                );
            }


            return sendJson(
                res,
                201,
                {
                    success: true,

                    room:
                        data
                }
            );
        }


        // ====================================================
        // ANONYMOUS VOTER
        // ====================================================

        if (
            method === 'POST' &&
            pathname === '/api/voter'
        ) {

            const body =
                await getBody(req);


            const voterUuid =
                body.voterUuid;


            if (
                !isUuid(
                    voterUuid
                )
            ) {

                return sendJson(
                    res,
                    400,
                    {
                        error:
                            'Invalid voter UUID.'
                    }
                );
            }


            try {

                const voter =
                    await ensureVoter(
                        voterUuid
                    );


                return sendJson(
                    res,
                    200,
                    {
                        success: true,

                        voter:
                            voter
                    }
                );

            } catch (error) {

                console.error(
                    'VOTER ERROR:',
                    error
                );


                return sendJson(
                    res,
                    500,
                    {
                        success: false,

                        error:
                            error.message,

                        code:
                            error.code ||
                            null,

                        details:
                            error.details ||
                            null,

                        hint:
                            error.hint ||
                            null
                    }
                );
            }
        }


        // ====================================================
        // GET ALL RATINGS
        // ====================================================

        if (
            method === 'GET' &&
            pathname === '/api/ratings'
        ) {

            const {
                data,
                error
            } = await supabase
                .from('ratings')
                .select(
                    `
                    id,
                    voter_uuid,
                    student_id,
                    room_id,
                    tier,
                    score,
                    created_at,
                    updated_at
                    `
                )
                .order(
                    'created_at',
                    {
                        ascending: true
                    }
                );


            if (error) {

                console.error(
                    'RATINGS ERROR:',
                    error
                );


                return sendJson(
                    res,
                    500,
                    {
                        error:
                            error.message,

                        code:
                            error.code,

                        details:
                            error.details,

                        hint:
                            error.hint
                    }
                );
            }


            return sendJson(
                res,
                200,
                data || []
            );
        }


        // ====================================================
        // CREATE / UPDATE RATING
        // ====================================================

        if (
            method === 'POST' &&
            pathname === '/api/rating'
        ) {

            const body =
                await getBody(req);


            const voterUuid =
                body.voterUuid;


            const studentId =
                String(
                    body.studentId ||
                    ''
                ).trim();


            const roomId =
                String(
                    body.roomId ||
                    ''
                ).trim();


            const tier =
                String(
                    body.tier ||
                    ''
                )
                    .trim()
                    .toUpperCase();


            const score =
                Number(
                    body.score
                );


            // ------------------------------------------------
            // VALIDATION
            // ------------------------------------------------

            if (
                !isUuid(
                    voterUuid
                )
            ) {

                return sendJson(
                    res,
                    400,
                    {
                        error:
                            'Invalid voter UUID.'
                    }
                );
            }


            if (
                !/^s\d+$/.test(
                    studentId
                )
            ) {

                return sendJson(
                    res,
                    400,
                    {
                        error:
                            'Invalid student ID.'
                    }
                );
            }


            if (
                !/^[a-zA-Z0-9_-]{2,80}$/
                    .test(roomId)
            ) {

                return sendJson(
                    res,
                    400,
                    {
                        error:
                            'Invalid room ID.'
                    }
                );
            }


            if (
                !validTier(
                    tier
                )
            ) {

                return sendJson(
                    res,
                    400,
                    {
                        error:
                            'Invalid tier. Expected S, A, B, C, D or F.'
                    }
                );
            }


            if (
                !Number.isFinite(
                    score
                ) ||
                score < 0 ||
                score > 10
            ) {

                return sendJson(
                    res,
                    400,
                    {
                        error:
                            'Score must be between 0 and 10.'
                    }
                );
            }


            // ------------------------------------------------
            // ENSURE VOTER
            // ------------------------------------------------

            try {

                await ensureVoter(
                    voterUuid
                );

            } catch (error) {

                console.error(
                    'VOTER CREATION ERROR:',
                    error
                );


                return sendJson(
                    res,
                    500,
                    {
                        success: false,

                        error:
                            'Could not create/find anonymous voter.',

                        message:
                            error.message,

                        code:
                            error.code ||
                            null,

                        details:
                            error.details ||
                            null,

                        hint:
                            error.hint ||
                            null
                    }
                );
            }


            // ------------------------------------------------
            // UPSERT RATING
            // ------------------------------------------------

            const ratingPayload = {

                voter_uuid:
                    voterUuid,

                student_id:
                    studentId,

                room_id:
                    roomId,

                tier:
                    tier,

                score:
                    score
            };


            const {
                data,
                error
            } = await supabase
                .from('ratings')
                .upsert(
                    ratingPayload,
                    {
                        onConflict:
                            'voter_uuid,student_id,room_id'
                    }
                )
                .select(
                    `
                    id,
                    voter_uuid,
                    student_id,
                    room_id,
                    tier,
                    score,
                    created_at,
                    updated_at
                    `
                )
                .single();


            if (error) {

                console.error(
                    'SUPABASE RATING ERROR:',
                    error
                );


                return sendJson(
                    res,
                    500,
                    {
                        success: false,

                        error:
                            error.message,

                        code:
                            error.code ||
                            null,

                        details:
                            error.details ||
                            null,

                        hint:
                            error.hint ||
                            null
                    }
                );
            }


            return sendJson(
                res,
                200,
                {
                    success: true,

                    message:
                        'Rating saved successfully.',

                    rating:
                        data
                }
            );
        }


        // ====================================================
        // NOT FOUND
        // ====================================================

        return sendJson(
            res,
            404,
            {
                error:
                    'API endpoint not found.'
            }
        );


    } catch (error) {

        console.error(
            'UNHANDLED VERCEL FUNCTION ERROR:',
            error
        );


        return sendJson(
            res,
            500,
            {
                success: false,

                error:
                    error.message ||
                    'Internal server error.'
            }
        );
    }
};
