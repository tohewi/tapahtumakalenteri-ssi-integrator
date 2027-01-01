import express from 'express'
import { ssiGetEventStaff } from '../lib/ssi-core/management.js'
import { log } from '../lib/logger.js'
import { AppError } from '../lib/errors/AppError.js'

function internalError(message) {
  return new AppError(message, 500, 'INTERNAL_ERROR')
}

const MATCH_COMPETITORS_QUERY = `
  query MatchCompetitors($ct: Int!, $id: String!) {
    event(content_type: $ct, id: $id) {
      id
      name
      starts
      squads {
        id
        number
        ... on NordicSquadNode {
          competitors { id status first_name last_name }
        }
        ... on IpscSquadNode {
          competitors { id status first_name last_name }
        }
        ... on PpcSquadNode {
          competitors { id status first_name last_name }
        }
        ... on CmpSquadNode {
          competitors { id status first_name last_name }
        }
        ... on PrecisionSquadNode {
          competitors { id status first_name last_name }
        }
        ... on GenericSquadNode {
          competitors { id status first_name last_name }
        }
      }
    }
  }
`

// Cup-level query: NordicSerieNode exposes the cup's own competitor list
// (canonical participant list, same source as the manage page) plus
// per-match competitors as a fallback when the cup list is empty.
const CUP_COMPETITORS_QUERY = `
  query CupCompetitors($id: String!) {
    event(content_type: 136, id: $id) {
      id
      name
      starts
      ... on NordicSerieNode {
        competitors { id status email shooter { first_name last_name email } }
        component_matches {
          included
          match {
            id name starts
            competitors { id status email first_name last_name }
          }
        }
      }
    }
  }
`

// Prefer email as the dedupe key (a person keeps one email across events);
// fall back to normalized name when no email is available.
function competitorKey({ email, firstName, lastName }) {
  if (email) return `e:${email.trim().toLowerCase()}`
  const name = `${firstName || ''} ${lastName || ''}`.trim().toLowerCase()
  return name ? `n:${name}` : null
}

export function createReportsRouter({ requireAuth, graphqlWithRefresh }) {
  const router = express.Router()
  // ============================================================
  // POST /api/report/cup-stats — Aggregate stats per cup/event
  // Body: { items: [{ id, name, contentType }] }
  // For cups (contentType 136) uses the cup-level competitor list;
  // falls back to component-match competitors when the cup list is
  // empty, and to squad-level competitors for standalone matches.
  // Returns per-cup participant counts and overall totals:
  //   cupCount, matchCount, entries (match slots), participations
  //   (per-cup deduped), uniqueCompetitors (globally deduped).
  // No personal data is returned — counts only.
  // ============================================================
  router.post('/cup-stats', requireAuth('reporting'), async (req, res, next) => {
    const items = req.body.items
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'items array required' })
    }
    if (items.length > 100) {
      return res.status(400).json({ error: 'Maximum 100 events per report' })
    }

    try {
      const allKeys = new Set()
      const cupRows = []

      for (const item of items) {
        const ct = item.contentType || 91
        const cupKeys = new Set()
        let entries = 0
        let matchCount = 0
        let name = item.name || ''
        let date = ''
        let source = 'matches'

        if (ct === 136) {
          const result = await graphqlWithRefresh(req.ssiSession, CUP_COMPETITORS_QUERY, {
            id: String(item.id),
          })
          const cup = result.event
          if (!cup) continue
          name = name || cup.name
          date = cup.starts ? cup.starts.split('T')[0] : ''

          const cupCompetitors = (cup.competitors || []).filter(c => c.status === 'a')
          const matches = (cup.component_matches || [])
            .filter(cm => cm.included && cm.match)
            .map(cm => cm.match)
          matchCount = matches.length

          if (cupCompetitors.length > 0) {
            source = 'cup'
            for (const c of cupCompetitors) {
              const key = competitorKey({
                email: c.shooter?.email || c.email,
                firstName: c.shooter?.first_name,
                lastName: c.shooter?.last_name,
              })
              if (key) { cupKeys.add(key); allKeys.add(key) }
            }
            // entries = approved competitor slots across component matches
            for (const match of matches) {
              entries += (match.competitors || []).filter(c => c.status === 'a').length
            }
          } else {
            // Fallback: dedupe across component-match competitor lists
            for (const match of matches) {
              for (const c of (match.competitors || [])) {
                if (c.status !== 'a') continue
                entries++
                const key = competitorKey({
                  email: c.email,
                  firstName: c.first_name,
                  lastName: c.last_name,
                })
                if (key) { cupKeys.add(key); allKeys.add(key) }
              }
            }
          }
        } else {
          const result = await graphqlWithRefresh(req.ssiSession, MATCH_COMPETITORS_QUERY, {
            ct,
            id: String(item.id),
          })
          const match = result.event
          if (!match) continue
          matchCount = 1
          name = name || match.name
          date = match.starts ? match.starts.split('T')[0] : ''
          for (const squad of (match.squads || [])) {
            for (const c of (squad.competitors || [])) {
              if (c.status !== 'a') continue
              entries++
              const key = competitorKey({ firstName: c.first_name, lastName: c.last_name })
              if (key) { cupKeys.add(key); allKeys.add(key) }
            }
          }
        }

        cupRows.push({ name, date, matchCount, entries, participants: cupKeys.size, source })
      }

      res.json({
        totals: {
          cupCount: cupRows.length,
          matchCount: cupRows.reduce((n, r) => n + r.matchCount, 0),
          entries: cupRows.reduce((n, r) => n + r.entries, 0),
          participations: cupRows.reduce((n, r) => n + r.participants, 0),
          uniqueCompetitors: allKeys.size,
        },
        cups: cupRows,
      })
    } catch (err) {
      log.error('[reports] Failed to generate cup stats:', err.message)
      return next(internalError('Failed to generate cup stats'))
    }
  })

  // ============================================================
  // POST /api/report/summary — Summary report for selected matches
  // Body: { matches: [{ id, contentType }, ...] }
  // Returns per-match: name, date, shooterCount, squadCount, shootersPerSquad, staff, staffCount
  // ============================================================
  router.post('/summary', requireAuth('reporting'), async (req, res, next) => {
    let matchList = req.body.matches
    if (!matchList && Array.isArray(req.body.matchIds)) {
      matchList = req.body.matchIds.map(id => ({ id, contentType: 91 }))
    }
    if (!Array.isArray(matchList) || matchList.length === 0) {
      return res.status(400).json({ error: 'matches array required' })
    }
    if (matchList.length > 200) {
      return res.status(400).json({ error: 'Maximum 200 matches per report' })
    }

    try {
      const rows = []

      for (const { id: matchId, contentType } of matchList) {
        const ct = contentType || 91
        const result = await graphqlWithRefresh(req.ssiSession, `
          query SummaryMatch($ct: Int!, $id: String!) {
            event(content_type: $ct, id: $id) {
              id
              name
              starts
              squads {
                id
                number
                comment
                ... on NordicSquadNode {
                  competitors { id status first_name last_name }
                }
                ... on IpscSquadNode {
                  competitors { id status first_name last_name }
                }
                ... on PpcSquadNode {
                  competitors { id status first_name last_name }
                }
                ... on CmpSquadNode {
                  competitors { id status first_name last_name }
                }
                ... on PrecisionSquadNode {
                  competitors { id status first_name last_name }
                }
                ... on GenericSquadNode {
                  competitors { id status first_name last_name }
                }
              }
            }
          }
        `, { ct, id: String(matchId) })

        if (!result.event) continue

        const match = result.event
        const matchDate = match.starts ? match.starts.split('T')[0] : ''

        // Scrape staff page to get admin names
        let staffNames = new Set()
        try {
          if (req.ssiSession.ssiCookies) {
            const staffList = await ssiGetEventStaff(ct, matchId, req.ssiSession.ssiCookies)
            for (const s of staffList) {
              staffNames.add(s.name.toLowerCase())
            }
          }
        } catch (staffErr) {
          log.debug(`[summary] Could not fetch staff for event ${ct}/${matchId}: ${staffErr.message}`)
        }

        // Build per-squad details with shooter count and admin count
        const allShooterNames = new Set()
        const allAdminNames = new Set()
        const squadDetails = (match.squads || []).map(sq => {
          const approved = (sq.competitors || []).filter(c => c.status === 'a')
          let adminCount = 0
          const names = []
          const adminNames = []
          for (const c of approved) {
            const name = `${c.first_name} ${c.last_name}`.trim()
            names.push(name)
            allShooterNames.add(name.toLowerCase())
            if (staffNames.has(name.toLowerCase())) {
              adminCount++
              adminNames.push(name)
              allAdminNames.add(name.toLowerCase())
            }
          }
          return {
            label: sq.comment || `Squad ${sq.number}`,
            description: sq.comment || '',
            shooters: approved.length,
            admins: adminCount,
            names,
            adminNames,
          }
        }).filter(sq => sq.shooters > 0)

        rows.push({
          match: match.name,
          date: matchDate,
          squadCount: squadDetails.length,
          squads: squadDetails,
          uniqueShooters: allShooterNames.size,
          uniqueAdmins: allAdminNames.size,
        })
      }

      res.json({ rows })
    } catch (err) {
      log.error('[reports] Failed to generate summary report:', err.message)
      return next(internalError('Failed to generate summary report'))
    }
  })

  // ============================================================
  // POST /api/report/matches — Generate report for selected matches
  // Body: { matches: [{ id, contentType }, ...] }
  // Returns approved shooters per squad per match with admin role
  // ============================================================
  router.post('/matches', requireAuth('reporting'), async (req, res, next) => {
    // Support both old format { matchIds } and new { matches }
    let matchList = req.body.matches
    if (!matchList && Array.isArray(req.body.matchIds)) {
      matchList = req.body.matchIds.map(id => ({ id, contentType: 91 }))
    }
    if (!Array.isArray(matchList) || matchList.length === 0) {
      return res.status(400).json({ error: 'matches array required' })
    }
    if (matchList.length > 200) {
      return res.status(400).json({ error: 'Maximum 200 matches per report' })
    }

    try {
      const rows = []

      for (const { id: matchId, contentType } of matchList) {
        const ct = contentType || 91
        const result = await graphqlWithRefresh(req.ssiSession, `
          query ReportMatch($ct: Int!, $id: String!) {
            event(content_type: $ct, id: $id) {
              id
              name
              starts
              squads {
                id
                number
                comment
                ... on NordicSquadNode {
                  competitors { id first_name last_name status }
                }
                ... on IpscSquadNode {
                  competitors { id first_name last_name status }
                }
                ... on PpcSquadNode {
                  competitors { id first_name last_name status }
                }
                ... on CmpSquadNode {
                  competitors { id first_name last_name status }
                }
                ... on PrecisionSquadNode {
                  competitors { id first_name last_name status }
                }
                ... on GenericSquadNode {
                  competitors { id first_name last_name status }
                }
              }
            }
          }
        `, { ct, id: String(matchId) })

        if (!result.event) continue

        const match = result.event
        const matchDate = match.starts ? match.starts.split('T')[0] : ''

        // Scrape staff page to get staff names for this event
        let staffNames = new Set()
        try {
          if (req.ssiSession.ssiCookies) {
            const staff = await ssiGetEventStaff(ct, matchId, req.ssiSession.ssiCookies)
            for (const s of staff) {
              staffNames.add(s.name.toLowerCase())
            }
          }
        } catch (staffErr) {
          log.debug(`[report] Could not fetch staff for event ${ct}/${matchId}: ${staffErr.message}`)
        }

        for (const squad of (match.squads || [])) {
          const squadLabel = squad.comment || `Squad ${squad.number}`
          const approved = (squad.competitors || []).filter(c => c.status === 'a')

          for (const comp of approved) {
            const compName = `${comp.first_name} ${comp.last_name}`.trim()
            const isStaff = staffNames.has(compName.toLowerCase())
            rows.push({
              match: match.name,
              date: matchDate,
              squad: squadLabel,
              name: compName,
              isAdmin: isStaff ? 'Y' : 'N',
            })
          }
        }
      }

      res.json({ rows })
    } catch (err) {
      log.error('[reports] Failed to generate report:', err.message)
      return next(internalError('Failed to generate report'))
    }
  })

  return router
}
